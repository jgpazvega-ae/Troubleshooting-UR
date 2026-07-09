'use strict';

const ftp = require('basic-ftp');
const { Readable } = require('stream');

/**
 * Sube el .urp generado a la carpeta programs del robot indicada por el
 * cliente. La dirección/credenciales del robot son configuración local del
 * edge-agent (config/site.env), nunca algo que llegue dictado por voz.
 *
 * @param {object} ftpConfig - { host, port, user, password, secure }
 * @param {string} remoteDir - p.ej. "/programs"
 * @param {string} fileName
 * @param {string} xmlContent
 */
async function uploadUrp(ftpConfig, remoteDir, fileName, xmlContent) {
  const client = new ftp.Client();
  client.ftp.verbose = false;
  try {
    await client.access({
      host: ftpConfig.host,
      port: ftpConfig.port || 21,
      user: ftpConfig.user,
      password: ftpConfig.password,
      secure: ftpConfig.secure ?? false,
    });
    await client.ensureDir(remoteDir);
    await client.uploadFrom(Readable.from(xmlContent), fileName);
  } finally {
    client.close();
  }
}

module.exports = { uploadUrp };
