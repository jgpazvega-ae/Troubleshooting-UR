'use strict';

require('dotenv').config({ path: process.env.SITE_ENV_PATH || './config/site.env' });

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name} (ver config/site.example.env)`);
  }
  return value;
}

module.exports = {
  siteId: required('SITE_ID'),
  robotFtp: {
    host: required('ROBOT_FTP_HOST'),
    port: Number(process.env.ROBOT_FTP_PORT || 21),
    user: required('ROBOT_FTP_USER'),
    password: required('ROBOT_FTP_PASSWORD'),
    secure: process.env.ROBOT_FTP_SECURE === 'true',
  },
  robotDashboardHost: process.env.ROBOT_DASHBOARD_HOST,
  iot: {
    endpoint: required('IOT_ENDPOINT'),
    certPath: required('IOT_CERT_PATH'),
    keyPath: required('IOT_KEY_PATH'),
    caPath: required('IOT_CA_PATH'),
    clientId: required('IOT_CLIENT_ID'),
  },
  waypointsCatalogPath: process.env.WAYPOINTS_CATALOG_PATH || './config/waypoints.json',
  urpTemplatePath: process.env.URP_TEMPLATE_PATH || './templates/base_template.urp',
  allowAutoRun: process.env.ALLOW_AUTO_RUN === 'true',
};
