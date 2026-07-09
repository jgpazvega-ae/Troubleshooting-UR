'use strict';

const { IoTDataPlaneClient, PublishCommand } = require('@aws-sdk/client-iot-data-plane');

const iotClient = new IoTDataPlaneClient({});

/**
 * Publica el TaskPlan ya validado en el topic MQTT que escucha el
 * edge-agent instalado en la red del cliente. El edge-agent es quien
 * decide, con su propia config local, si genera el .urp, lo sube por FTP
 * y (si autoRun del site lo permite) lo carga/ejecuta.
 *
 * @param {object} plan - TaskPlan validado contra task-plan.schema.json.
 */
async function publishTaskPlan(plan) {
  const topic = `sites/${plan.siteId}/task-plans`;

  await iotClient.send(
    new PublishCommand({
      topic,
      payload: Buffer.from(JSON.stringify(plan)),
      qos: 1,
    })
  );
}

module.exports = { publishTaskPlan };
