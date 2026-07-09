'use strict';

const fs = require('fs');
const path = require('path');
const Ajv = require('ajv');
const { mqtt, iot } = require('aws-iot-device-sdk-v2');

const config = require('./config');
const { loadCatalog } = require('./services/catalogLoader');
const { generateUrp, UnknownReferenceError } = require('./services/urpTemplateEngine');
const { uploadUrp } = require('./services/ftpUploader');
const { loadAndPlay } = require('./services/dashboardServerClient');

const taskPlanSchema = require('../../shared/schemas/task-plan.schema.json');
const ajv = new Ajv({ allErrors: true, strict: false });
const validatePlan = ajv.compile(taskPlanSchema);

async function handlePlan(catalog, planBuffer) {
  let plan;
  try {
    plan = JSON.parse(planBuffer.toString('utf8'));
  } catch (err) {
    console.error('Mensaje IoT no es JSON válido, se descarta:', err.message);
    return;
  }

  // Nunca confiar ciegamente en lo que llega de la nube: se revalida el
  // esquema y el siteId localmente antes de tocar el robot.
  if (!validatePlan(plan)) {
    console.error('TaskPlan inválido, se descarta:', JSON.stringify(validatePlan.errors));
    return;
  }
  if (plan.siteId !== config.siteId) {
    console.error(`TaskPlan para siteId="${plan.siteId}" recibido en el agente de "${config.siteId}", se descarta.`);
    return;
  }

  let generated;
  try {
    generated = generateUrp(plan, catalog, config.urpTemplatePath);
  } catch (err) {
    if (err instanceof UnknownReferenceError) {
      console.error('Referencia desconocida en el TaskPlan, se descarta:', err.message);
      return;
    }
    throw err;
  }

  console.log(`Generado ${generated.fileName} para el plan ${plan.planId} (${plan.sourceUtterance})`);

  await uploadUrp(config.robotFtp, catalog.robot.ftpProgramsPath, generated.fileName, generated.xml);
  console.log(`Subido ${generated.fileName} a ${catalog.robot.ftpProgramsPath} vía FTP.`);

  // Doble candado: el plan debe pedir autoRun Y la config local del site
  // debe permitirlo explícitamente. Por defecto ALLOW_AUTO_RUN=false, es
  // decir: un técnico carga y da Play manualmente en el pendant.
  if (plan.autoRun && config.allowAutoRun) {
    if (!config.robotDashboardHost) {
      console.error('autoRun solicitado pero ROBOT_DASHBOARD_HOST no está configurado; se omite.');
      return;
    }
    const programName = plan.programName || plan.planId;
    const result = await loadAndPlay(config.robotDashboardHost, programName);
    console.log('Programa cargado y arrancado automáticamente:', result);
  }
}

async function main() {
  const catalog = loadCatalog(config.waypointsCatalogPath);
  if (catalog.siteId !== config.siteId) {
    throw new Error(
      `El catálogo cargado es del site "${catalog.siteId}" pero SITE_ID configurado es "${config.siteId}"`
    );
  }

  const connectionConfig = iot.AwsIotMqttConnectionConfigBuilder.new_mtls_builder_from_path(
    config.iot.certPath,
    config.iot.keyPath
  )
    .with_certificate_authority_from_path(undefined, config.iot.caPath)
    .with_client_id(config.iot.clientId)
    .with_endpoint(config.iot.endpoint)
    .build();

  const client = new mqtt.MqttClient();
  const connection = client.new_connection(connectionConfig);

  connection.on('interrupt', (error) => console.error('Conexión IoT interrumpida:', error));
  connection.on('resume', () => console.log('Conexión IoT restablecida.'));

  await connection.connect();
  console.log(`Conectado a AWS IoT Core como ${config.iot.clientId}.`);

  const topic = `sites/${config.siteId}/task-plans`;
  await connection.subscribe(topic, mqtt.QoS.AtLeastOnce, (_topic, payload) => {
    handlePlan(catalog, Buffer.from(payload)).catch((err) => {
      console.error('Error procesando TaskPlan:', err);
    });
  });
  console.log(`Suscrito a ${topic}. Esperando tareas dictadas por voz...`);
}

main().catch((err) => {
  console.error('Fallo fatal en el edge-agent:', err);
  process.exit(1);
});
