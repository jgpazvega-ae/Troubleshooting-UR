# Edge agent

Servicio Node.js que se instala **en la red local del cliente** (un PC industrial,
un gateway, una Raspberry Pi con acceso de red al robot). Es el único componente
que necesita visibilidad de red hacia el controlador del robot.

## Qué hace

1. Se conecta a AWS IoT Core (mTLS) y se suscribe a `sites/<SITE_ID>/task-plans`.
2. Al recibir un `TaskPlan` (JSON, ver `shared/schemas/task-plan.schema.json`):
   - Lo revalida localmente contra el esquema y comprueba que el `siteId` coincide
     con el de este agente (nunca confía ciegamente en lo recibido de la nube).
   - Genera un `.urp` a partir de `templates/base_template.urp`, insertando los
     pasos del plan como nodos `Move` en modo **OptiMove**, referenciando solo
     waypoints/subprogramas ya enseñados en el robot (`config/waypoints.json`).
   - Sube el `.urp` por FTP a la carpeta de programas del robot
     (`catalog.robot.ftpProgramsPath`, típicamente `/programs`).
   - Si `plan.autoRun === true` **y** `ALLOW_AUTO_RUN=true` en `config/site.env`,
     usa el Dashboard Server (puerto 29999) para cargar y arrancar el programa.
     Por defecto esto está desactivado: un técnico carga y da *Play* desde el
     pendant.

## Puesta en marcha

```bash
cd edge-agent
npm install
cp config/site.example.env config/site.env   # rellenar con los datos reales
cp config/waypoints.example.json config/waypoints.json  # adaptar al site real
# sustituir templates/base_template.urp por un .urp real exportado del robot
# (ver el comentario de cabecera de ese archivo)
npm start
```

## Requisitos previos en el robot / planta

- Un técnico debe **enseñar en PolyScope** cada waypoint y subprograma que
  aparezca en `config/waypoints.json`, verificando físicamente que son seguros,
  y exportar ese programa como plantilla base.
- El controlador debe tener habilitado el servidor FTP y el Dashboard Server
  (puerto 29999) en su red local, con un usuario FTP dedicado con permisos
  solo sobre la carpeta de programas.
- El PC/gateway donde corre este agente necesita: (a) conectividad de red con
  el robot (FTP + 29999) y (b) salida a internet hacia AWS IoT Core.

## Certificados AWS IoT

Coloca en `certs/` los tres ficheros de tu Thing de AWS IoT Core
(`device.pem.crt`, `private.pem.key`, `AmazonRootCA1.pem`) y referencia sus
rutas en `config/site.env`. Cada site/cliente debe tener su propio Thing y
certificado, con una policy IoT que solo le permita `Subscribe`/`Receive` en
`sites/<SITE_ID>/task-plans` (no en los de otros clientes).
