'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Anthropic = require('@anthropic-ai/sdk');
const Ajv = require('ajv');

const taskPlanSchema = require('../../../../shared/schemas/task-plan.schema.json');

const ajv = new Ajv({ allErrors: true, strict: false });
ajv.addSchema(taskPlanSchema, taskPlanSchema.$id);

// Los steps que puede emitir el LLM son exactamente los mismos que en el
// TaskPlan final; solo cambia que aquí no se exige planId/siteId/createdAt,
// que los añade el Lambda tras la validación (nunca los decide el modelo).
const draftPlanSchema = {
  type: 'object',
  required: ['steps'],
  additionalProperties: false,
  properties: {
    programName: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' },
    steps: {
      type: 'array',
      minItems: 1,
      maxItems: 50,
      items: { $ref: `${taskPlanSchema.$id}#/$defs/step` },
    },
  },
};
const validateDraftPlan = ajv.compile(draftPlanSchema);

class TaskPlanValidationError extends Error {
  constructor(message, details) {
    super(message);
    this.name = 'TaskPlanValidationError';
    this.details = details;
  }
}

function buildSystemPrompt(catalog) {
  const waypointLines = catalog.waypoints
    .map((wp) => `- id="${wp.id}" (nombres: ${[wp.label, ...(wp.aliases || [])].join(', ')})`)
    .join('\n');
  const subprogramLines = catalog.subprograms
    .map((sp) => `- id="${sp.id}" (nombres: ${[sp.label, ...(sp.aliases || [])].join(', ')})`)
    .join('\n');

  return `Eres el planificador de tareas de un robot colaborativo Universal Robots.

Tu única función es traducir la orden de un operario a una secuencia de pasos
estructurados usando EXCLUSIVAMENTE las posiciones y subprogramas que ya están
enseñados y validados físicamente en el robot. Bajo ninguna circunstancia
inventes coordenadas, waypoints o subprogramas que no aparezcan en este
catálogo: si el operario pide algo que no existe en el catálogo, no generes
ese paso y dilo en tu respuesta de texto.

Catálogo de waypoints disponibles en esta planta:
${waypointLines || '(ninguno configurado)'}

Catálogo de subprogramas (ciclos completos) disponibles en esta planta:
${subprogramLines || '(ninguno configurado)'}

Reglas:
- Todo paso de movimiento ("move") debe usar motionType "optimove" y un
  speedPercent entre 1 y 100 (usa 50 si el operario no especifica velocidad;
  usa un valor menor si pide "despacio" o "con cuidado", mayor si pide
  "rápido", pero nunca más de 80 salvo que el operario lo pida explícitamente).
- Usa "loop" cuando el operario pida repetir una secuencia N veces.
- Usa "gripper" con action "open"/"close" para acciones de agarrar/soltar.
- Si la orden es ambigua, ininteligible o no se puede mapear al catálogo,
  responde solo con texto explicando qué falta, usando la herramienta
  "reject_task" en vez de "emit_task_plan".`;
}

const TOOLS = [
  {
    name: 'emit_task_plan',
    description:
      'Emite el plan de pasos estructurado que ejecutará el robot, usando solo waypoints/subprogramas del catálogo.',
    input_schema: {
      type: 'object',
      required: ['steps', 'summaryForOperator'],
      properties: {
        programName: { type: 'string' },
        steps: { type: 'array', items: { type: 'object' } },
        summaryForOperator: {
          type: 'string',
          description:
            'Resumen breve en español, en lenguaje natural, de lo que hará el robot, para leérselo al operario y que confirme antes de ejecutar.',
        },
      },
    },
  },
  {
    name: 'reject_task',
    description: 'Usar cuando la orden no se puede mapear de forma segura al catálogo disponible.',
    input_schema: {
      type: 'object',
      required: ['reasonForOperator'],
      properties: {
        reasonForOperator: { type: 'string' },
      },
    },
  },
];

/**
 * Convierte una orden dictada en lenguaje natural en un TaskPlan validado,
 * o lanza TaskPlanValidationError / devuelve un rechazo explicable al operario.
 *
 * @param {string} utterance - Texto dictado por el operario.
 * @param {object} catalog - Catálogo de waypoints/subprogramas del site (waypoint-catalog.schema.json).
 * @param {string} siteId
 * @returns {Promise<{ plan: object, summaryForOperator: string } | { rejected: true, reason: string }>}
 */
async function planTask(utterance, catalog, siteId) {
  const anthropic = new Anthropic();

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-5',
    max_tokens: 1024,
    system: buildSystemPrompt(catalog),
    tools: TOOLS,
    tool_choice: { type: 'any' },
    messages: [{ role: 'user', content: utterance }],
  });

  const toolUse = response.content.find((block) => block.type === 'tool_use');
  if (!toolUse) {
    throw new TaskPlanValidationError('El modelo no devolvió un plan ni un rechazo.', response);
  }

  if (toolUse.name === 'reject_task') {
    return { rejected: true, reason: toolUse.input.reasonForOperator };
  }

  const draft = {
    programName: toolUse.input.programName,
    steps: toolUse.input.steps,
  };

  if (!validateDraftPlan(draft)) {
    throw new TaskPlanValidationError('El plan generado no cumple el esquema.', validateDraftPlan.errors);
  }

  assertReferencesExistInCatalog(draft.steps, catalog);

  const plan = {
    planId: crypto.randomUUID(),
    siteId,
    createdAt: new Date().toISOString(),
    sourceUtterance: utterance,
    programName: draft.programName,
    autoRun: false,
    steps: draft.steps,
  };

  if (!ajv.validate(taskPlanSchema.$id, plan)) {
    throw new TaskPlanValidationError('El TaskPlan final no cumple el esquema.', ajv.errors);
  }

  return { plan, summaryForOperator: toolUse.input.summaryForOperator };
}

function assertReferencesExistInCatalog(steps, catalog) {
  const waypointIds = new Set(catalog.waypoints.map((w) => w.id));
  const subprogramIds = new Set(catalog.subprograms.map((s) => s.id));

  const walk = (list) => {
    for (const step of list) {
      if (step.type === 'move' && !waypointIds.has(step.waypointId)) {
        throw new TaskPlanValidationError(`Waypoint desconocido: ${step.waypointId}`);
      }
      if (step.type === 'subprogram' && !subprogramIds.has(step.subprogramId)) {
        throw new TaskPlanValidationError(`Subprograma desconocido: ${step.subprogramId}`);
      }
      if (step.type === 'loop') {
        walk(step.steps);
      }
    }
  };
  walk(steps);
}

module.exports = { planTask, TaskPlanValidationError };
