'use strict';

const net = require('net');

const DASHBOARD_PORT = 29999;

function sendCommand(host, command) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port: DASHBOARD_PORT }, () => {
      socket.write(`${command}\n`);
    });

    let response = '';
    socket.on('data', (data) => {
      response += data.toString();
      socket.end();
    });
    socket.on('close', () => resolve(response.trim()));
    socket.on('error', reject);
    socket.setTimeout(5000, () => {
      socket.destroy();
      reject(new Error(`Timeout esperando respuesta del Dashboard Server (${command})`));
    });
  });
}

/**
 * Carga y arranca un programa ya subido a /programs, vía el Dashboard
 * Server (puerto 29999). Función deliberadamente separada y solo invocada
 * desde el orquestador cuando TANTO el TaskPlan como la config local del
 * site tienen autoRun habilitado (defensa en profundidad: la nube por sí
 * sola no puede arrancar el robot si el site no lo ha permitido de forma
 * explícita en su configuración local).
 *
 * @param {string} robotHost
 * @param {string} programName - nombre sin extensión .urp
 */
async function loadAndPlay(robotHost, programName) {
  const loadResponse = await sendCommand(robotHost, `load ${programName}.urp`);
  if (!/loading program/i.test(loadResponse)) {
    throw new Error(`El robot rechazó la carga del programa: ${loadResponse}`);
  }
  const playResponse = await sendCommand(robotHost, 'play');
  if (!/starting program/i.test(playResponse)) {
    throw new Error(`El robot rechazó el arranque del programa: ${playResponse}`);
  }
  return { loadResponse, playResponse };
}

module.exports = { loadAndPlay, sendCommand };
