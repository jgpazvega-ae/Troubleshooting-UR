'use strict';

const fs = require('fs');
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');

class UnknownReferenceError extends Error {}

/**
 * Motor de plantillas .urp: parte de un programa PolyScope ya creado y
 * verificado a mano por un técnico (base_template.urp), localiza sus
 * Waypoints/Subprogramas por id, y añade dentro del nodo
 * <Sequence id="generated_sequence"> la secuencia de pasos del TaskPlan.
 *
 * IMPORTANTE: los nombres de etiqueta/atributo usados aquí (Waypoints,
 * Waypoint, Subprograms, Subprogram, Sequence, Move, SetIO, Wait,
 * CallSubprogram, Loop) son los definidos por edge-agent/templates/base_template.urp,
 * NO el esquema real (propietario y no documentado) de PolyScope. Antes de
 * ir a producción hay que sustituir la plantilla por un .urp real exportado
 * del robot del cliente y adaptar los selectores de este módulo si los
 * nombres reales difieren. Ver el comentario de cabecera de base_template.urp.
 */

function loadTemplate(templatePath) {
  const xml = fs.readFileSync(templatePath, 'utf8');
  return new DOMParser().parseFromString(xml, 'text/xml');
}

function findById(doc, tagName, idValue) {
  const nodes = doc.getElementsByTagName(tagName);
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes.item(i).getAttribute('id') === idValue) {
      return nodes.item(i);
    }
  }
  return null;
}

function buildStepNode(doc, step, catalog) {
  switch (step.type) {
    case 'move': {
      const waypoint = catalog.waypointsById.get(step.waypointId);
      if (!waypoint) {
        throw new UnknownReferenceError(`Waypoint desconocido en el catálogo local: ${step.waypointId}`);
      }
      if (!findById(doc, 'Waypoint', waypoint.templateNodeId)) {
        throw new UnknownReferenceError(
          `El waypoint "${step.waypointId}" (templateNodeId="${waypoint.templateNodeId}") no existe en la plantilla .urp`
        );
      }
      const moveEl = doc.createElement('Move');
      moveEl.setAttribute('motionType', 'OptiMove');
      moveEl.setAttribute('speed', String(step.speedPercent ?? 50));
      const ref = doc.createElement('WaypointRef');
      ref.setAttribute('id', waypoint.templateNodeId);
      moveEl.appendChild(ref);
      return moveEl;
    }
    case 'gripper': {
      const el = doc.createElement('SetIO');
      el.setAttribute('action', step.action);
      if (step.toolId) el.setAttribute('tool', step.toolId);
      return el;
    }
    case 'wait': {
      const el = doc.createElement('Wait');
      el.setAttribute('seconds', String(step.seconds));
      return el;
    }
    case 'subprogram': {
      const sub = catalog.subprogramsById.get(step.subprogramId);
      if (!sub) {
        throw new UnknownReferenceError(`Subprograma desconocido en el catálogo local: ${step.subprogramId}`);
      }
      if (!findById(doc, 'Subprogram', sub.templateSubprogramId)) {
        throw new UnknownReferenceError(
          `El subprograma "${step.subprogramId}" (templateSubprogramId="${sub.templateSubprogramId}") no existe en la plantilla .urp`
        );
      }
      const el = doc.createElement('CallSubprogram');
      el.setAttribute('ref', sub.templateSubprogramId);
      return el;
    }
    case 'loop': {
      const el = doc.createElement('Loop');
      el.setAttribute('count', String(step.count));
      for (const child of step.steps) {
        el.appendChild(buildStepNode(doc, child, catalog));
      }
      return el;
    }
    default:
      throw new Error(`Tipo de step no soportado: ${step.type}`);
  }
}

/**
 * @param {object} plan - TaskPlan validado (ver shared/schemas/task-plan.schema.json)
 * @param {object} catalog - catálogo cargado con catalogLoader.loadCatalog
 * @param {string} templatePath - ruta al .urp base para este site
 * @returns {{ xml: string, fileName: string }}
 */
function generateUrp(plan, catalog, templatePath) {
  const doc = loadTemplate(templatePath);

  const sequenceEl = findById(doc, 'Sequence', 'generated_sequence');
  if (!sequenceEl) {
    throw new Error('La plantilla .urp no contiene <Sequence id="generated_sequence">');
  }

  for (const step of plan.steps) {
    sequenceEl.appendChild(buildStepNode(doc, step, catalog));
  }

  const root = doc.getElementsByTagName('URProgram').item(0);
  const programName = plan.programName || plan.planId;
  root.setAttribute('name', programName);
  root.setAttribute('directory', catalog.robot.ftpProgramsPath);

  return {
    xml: new XMLSerializer().serializeToString(doc),
    fileName: `${programName}.urp`,
  };
}

module.exports = { generateUrp, UnknownReferenceError };
