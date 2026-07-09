# Alexa skill: control de tareas UR

Skill custom en español (invocation name "control de tareas") que recibe la
orden dictada, la convierte en un `TaskPlan` validado usando Claude, se lo lee
al operario para confirmación, y solo tras confirmarlo lo publica en AWS IoT
Core para que el `edge-agent` del cliente lo procese.

## Flujo de una interacción

1. **LaunchRequest** → saludo e instrucciones.
2. **DictateTaskIntent** (`{TaskDescription}` en `AMAZON.SearchQuery`) →
   - Resuelve `siteId` a partir del `userId` de Alexa (`services/siteRegistry.js`,
     tabla DynamoDB `ur-task-dictation-sites`; el alta usuario↔site la hace un
     instalador, nunca se elige por voz).
   - Llama a Claude (`services/taskPlanner.js`) con el catálogo de
     waypoints/subprogramas del site como único vocabulario permitido. El
     modelo usa `tool_choice` forzado a `emit_task_plan` o `reject_task`: si la
     orden no encaja de forma segura en el catálogo, se rechaza explicando por
     qué en vez de inventar una posición.
   - Valida el plan devuelto contra `shared/schemas/task-plan.schema.json` y
     contra el catálogo real (ids existentes) antes de aceptarlo.
   - Guarda el plan en `sessionAttributes.pendingPlan` y lee un resumen,
     pidiendo confirmación.
3. **ConfirmPlanIntent** → publica el plan en
   `sites/<siteId>/task-plans` (`services/iotPublisher.js`).
   **RejectPlanIntent** → descarta el plan pendiente sin enviarlo.

## Por qué hay un paso de confirmación

El modelo interpreta lenguaje natural libre; antes de que cualquier cosa
llegue a tocar un robot físico, el operario oye un resumen en español de lo
que va a hacer el robot y tiene que confirmarlo explícitamente. Esto es
además de (no en lugar de) la validación estructural contra el esquema y el
catálogo.

## Despliegue

1. Crear la skill en el [Alexa Developer Console](https://developer.amazon.com/alexa/console/ask)
   o vía `ask-cli`, usando `skill-package/` como skill package.
2. Desplegar `lambda/` como función AWS Lambda (Node 18+) y enlazarla como
   endpoint de la skill.
3. Variables de entorno de la Lambda: `SITE_REGISTRY_TABLE`,
   `ANTHROPIC_API_KEY` (usada implícitamente por `@anthropic-ai/sdk`).
4. Dar a la Lambda permisos IAM de `iot:Publish` sobre
   `arn:aws:iot:<region>:<account>:topic/sites/*/task-plans` y de lectura
   sobre la tabla DynamoDB de sites.
