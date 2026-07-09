# Troubleshooting-UR — Control por voz de tareas en Universal Robots

Dicta una tarea a Alexa en lenguaje natural y el sistema genera un programa
PolyScope (`.urp`, con movimientos en modo **OptiMove**) y lo entrega, vía
FTP, en la carpeta `programs` del robot del cliente indicado.

## Por qué esta arquitectura

- **Alexa no puede hablar directamente con el robot.** El robot vive en la red
  interna de la planta del cliente; Lambda (donde corre la skill) no tiene ni
  debe tener visibilidad de esa red. Por eso Alexa/Lambda solo publican un
  *plan de tarea* a AWS IoT Core, y un **agente local (`edge-agent`)** instalado
  en la planta del cliente es quien realmente genera el `.urp` y lo sube por
  FTP.
- **El lenguaje natural nunca genera coordenadas nuevas.** Un LLM inventando
  posiciones cartesianas para un brazo robótico industrial es un riesgo físico
  inaceptable. En su lugar, un técnico enseña de antemano en PolyScope los
  waypoints y subprogramas reales y verificados (`edge-agent/config/waypoints.json`);
  la orden dictada solo selecciona y parametriza (posición, pieza, repeticiones)
  entre esas posiciones ya validadas.
- **Confirmación humana antes de tocar el robot.** Alexa lee un resumen del
  plan generado y exige confirmación explícita antes de publicarlo. Por
  defecto, además, el programa solo se **sube** a la carpeta `programs`; cargarlo
  y ejecutarlo (`Play`) lo hace un técnico desde el pendant. La ejecución
  automática vía Dashboard Server es una opción explícita, desactivada por
  defecto, pensada para habilitarse más adelante cuando el cliente lo decida.

## Componentes

```
alexa-skill/     Skill custom de Alexa (es-ES) + Lambda: voz -> TaskPlan validado -> AWS IoT Core
edge-agent/      Servicio Node.js en la red del cliente: IoT -> genera .urp (OptiMove) -> FTP al robot
shared/schemas/  Contrato JSON entre ambos: TaskPlan y catálogo de waypoints
```

```
Operario ──voz──> Echo ──> Alexa Skill (Lambda)
                              │  1. resuelve siteId del usuario/dispositivo
                              │  2. LLM interpreta la orden contra el catálogo
                              │     del site (solo puede referenciar posiciones
                              │     ya enseñadas, nunca inventa coordenadas)
                              │  3. valida el plan contra el esquema JSON
                              │  4. lee resumen y pide confirmación por voz
                              ▼
                    (tras confirmar) AWS IoT Core
                        topic sites/<siteId>/task-plans
                              │
                              ▼
                    edge-agent (en la red del cliente)
                              │  1. revalida esquema + siteId localmente
                              │  2. genera .urp desde plantilla (nodos OptiMove)
                              │  3. sube el .urp por FTP a /programs del robot
                              │  4. (opcional, si el site lo permite) load+play
                              ▼
                    Robot Universal Robots (PolyScope)
```

## Puesta en marcha

Ver `alexa-skill/README.md` y `edge-agent/README.md` para el despliegue de
cada componente. Requiere, por cada cliente/planta nuevo:

1. Dar de alta el `siteId` y su catálogo de waypoints/subprogramas
   (enseñados y verificados por un técnico en PolyScope).
2. Instalar el `edge-agent` en un equipo con red hacia el robot (FTP +
   Dashboard Server) y salida a internet hacia AWS IoT Core, con su propio
   certificado/Thing de IoT.
3. Vincular el dispositivo Alexa del cliente a su `siteId` en la tabla de
   registro de sites.

## Estado del proyecto

Este es un scaffold funcional de la arquitectura completa (esquemas, skill,
Lambda, edge-agent, motor de plantillas `.urp`), pensado para validar el
diseño y servir de punto de partida. Antes de producción falta, entre otras
cosas:

- Sustituir `edge-agent/templates/base_template.urp` por un `.urp` real
  exportado del robot y versión de PolyScope del cliente (el formato `.urp`
  es propietario y no está documentado oficialmente; la plantilla incluida es
  ilustrativa — ver el comentario de cabecera del archivo).
- Pruebas end-to-end contra URSim antes de tocar un robot físico.
- Alta/gestión real de sites (hoy `siteRegistry.js` asume una tabla DynamoDB
  ya poblada manualmente).
