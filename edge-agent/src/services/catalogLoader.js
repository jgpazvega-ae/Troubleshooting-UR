'use strict';

const fs = require('fs');
const path = require('path');
const Ajv = require('ajv');

const catalogSchema = require('../../../shared/schemas/waypoint-catalog.schema.json');

const ajv = new Ajv({ allErrors: true, strict: false });
const validateCatalog = ajv.compile(catalogSchema);

/**
 * Carga y valida el catálogo de waypoints/subprogramas de este site.
 * Es la única fuente de verdad sobre qué posiciones existen realmente en
 * el robot; el edge-agent nunca acepta un waypointId que no esté aquí,
 * aunque ya venga "validado" desde la nube.
 *
 * @param {string} catalogPath - ruta al JSON de catálogo del site (ver config/waypoints.example.json)
 */
function loadCatalog(catalogPath) {
  const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

  if (!validateCatalog(raw)) {
    throw new Error(`Catálogo de waypoints inválido (${catalogPath}): ${JSON.stringify(validateCatalog.errors)}`);
  }

  const waypointsById = new Map(raw.waypoints.map((wp) => [wp.id, wp]));
  const subprogramsById = new Map(raw.subprograms.map((sp) => [sp.id, sp]));

  return {
    siteId: raw.siteId,
    robot: raw.robot,
    waypointsById,
    subprogramsById,
  };
}

module.exports = { loadCatalog };
