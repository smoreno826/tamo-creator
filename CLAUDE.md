# TAMO CREATOR · guía para agentes

Proyecto final de Inteligencia Artificial. Dos personas: **Santiago** (dueño del repositorio, identidad TAMO STUDIO, app e integración) y **jriesgo** (`jriesgo-stack`, parámetros de corrección para creadores).

## Qué es
App local (Node + Vite + JS sin framework + three.js) que guía a un creador para producir motion graphics, video con IA generativa y animación 3D usando **sus propias cuentas**: Claude Code o Codex como agente, Higgsfield para IA generativa. La app no cobra, no guarda llaves y no llama APIs de pago por su cuenta.

## Reglas del producto (no negociables)
- **Honestidad ante todo.** Costos como estimado con rango, nunca como dato oficial. Decir cuándo algo consume uso de la cuenta, antes de que ocurra, y pedir confirmación.
- **Créditos:** el agente propone (`GENERACIONES.json`) y el usuario aprueba con el costo que da Higgsfield. Solo la app envía, exactamente lo cotizado y una sola vez. Nunca reintentar un envío; esperar y descargar sí se puede repetir.
- **Detener:** debe detener de verdad. No decir que algo se detuvo, terminó o está conectado sin haberlo comprobado.
- **Permisos:** mostrar antes de producir qué podrá hacer Claude, incluidos los límites que no se pueden garantizar. Las carpetas del usuario, siempre en solo lectura.
- **Acceso:** dos niveles, «Protegido» (por defecto) y «Acceso completo». El completo se explica con lo que tiene a favor y en contra, se confirma aparte en cada producción y nunca se activa solo. No afloja los bloqueos (Higgsfield, publicar, carpetas del usuario), y hay que decir que en ese modo no se pueden garantizar al 100 %.
- **Avance:** mientras Claude produce, la app muestra una sola ventana y no deja crear ni lanzar nada más. El tiempo que falta es un estimado con rango, y se dice así.
- **Correcciones:** con Claude se mandan desde la app, sin abrir la terminal. Con Codex, por comando.
- **Audio:** avisar que el audio generado por IA suena genérico; recomendar la carpeta de sonidos del usuario.
- **Modelos:** explicar que el esfuerzo pesa más que el nombre del modelo.
- **Preview:** todo storyboard lleva la etiqueta de que no es el video final. El storyboard con IA es opcional, se confirma con su costo estimado, corre en modo protegido y solo escribe `STORYBOARD.json`; el usuario lo corrige y lo puede deshacer.
- **Referencia propia:** es guía, no material para copiar. Se avisa que el resultado se acerca pero no la iguala.
- **Estilos:** la dirección de arte, los prompts y las muestras en video son propios. Las bibliotecas de internet (como prompt-motion.com) sirven de inspiración; no se copia su material.
- **Motor:** con Codex siempre Hyperframes; con Claude, Hyperframes o libre.
- Interfaz en español de México, tono amable y directo, sin tecnicismos innecesarios.

## Identidad visual
La de TAMO STUDIO (tamostudio.mx): carbón `#1b1d1a`, ámbar `#ffb700`, crema `#fff8ef`, Poppins + IBM Plex Mono, esquinas rectas (el único círculo es el botón de reproducir), grano sutil. El verde `#5fe08a` significa solo "corrección". Tokens en `src/styles.css`.

## Mapa
| Ruta | Qué hay |
| --- | --- |
| `server/index.mjs` | Servidor local (solo 127.0.0.1 y solo su propia página): rutas, conexiones, proyectos y revisión previa |
| `server/procesos.mjs` | Abrir y detener programas sin pasar por la terminal |
| `server/permisos.mjs` | Lista de permisos de cada proyecto (`.tamo/permisos.json`) |
| `server/cuentas.mjs` | Iniciar y cerrar sesión en Claude Code, Codex y Higgsfield con su programa oficial; nunca ve contraseñas |
| `server/agente.mjs` | Producir y corregir con Claude, ver su avance (su lista de pasos y cuánto falta), responderle y detenerlo. Una producción a la vez, con el nivel de acceso que se confirmó |
| `server/higgsfield.mjs` | Cotizar, aprobar, enviar y descargar IA generativa; catálogo de modelos para el agente |
| `server/archivos.mjs` | Guardado seguro (en Windows puede fallar por un instante si algo lee el archivo) |
| `src/data/opciones.js` | Todo lo que pregunta el asistente: tipos, modelos, esfuerzos, planes y niveles de acceso |
| `src/data/estilos.js` | La base de estilos visuales: dirección de arte, técnica y prompts de imagen y video de cada uno |
| `estilos/` · `scripts/estilos.mjs` | La muestra animada de cada estilo (composición de Hyperframes; reglas en `estilos/README.md`). `npm run estilos` las renderiza a `public/estilos/` (video, portada y hoja de cuadros). Correrlo al cambiar una muestra |
| `tipos/` | El ejemplo real de cada tipo de video (Hyperframes, tomas de IA ya generadas en `assets/` y el making-of de ABDUKTION; reglas en `tipos/README.md`). `npm run tipos` los arma a `public/tipos/` sin gastar. Regenerar una toma de IA sí gasta créditos: cotizar y pedir permiso |
| `src/lib/estimador.js` | Estimado de gasto y de tiempo de producción, con sus supuestos |
| `src/lib/brief.js` | Genera `BRIEF.md`, `PROMPT.md`, `CORRECCIONES-vNN.md` y el comando para la terminal |
| `src/lib/revisiones.js` | Correcciones y ajustes separados por versión del video |
| `src/views/` | Pantallas: bienvenida (consejos y advertencias de la primera vez), inicio, asistente, storyboard (preview), producción (panel para lanzar), revisión, cuentas (`conexiones.js`) y la caja para iniciar sesión (`sesion.js`), que también aparece al producir. Además: `foco.js` (la ventana de producción: avance, pasos, responder y detener), `ia.js` (aprobar IA generativa, dentro de esa ventana), `acceso.js` (tarjetas y advertencia del nivel de acceso), `muestras.js` (los videos de los estilos y de los tipos, y su botón de pausa) y `referencia.js` («Tu propia referencia»: prepara en el navegador las imágenes y los cuadros de un video) |
| `src/lib/referencias.js` · `src/lib/storyboard.js` | Las referencias propias pendientes de guardar (y su ruta) · la revisión de `STORYBOARD.json`, el storyboard que escribe la IA (el servidor y el Preview usan la misma) |
| `colaboradores/santiago/` · `colaboradores/jriesgo/` | Trabajo en bruto de cada quien |
| `colaboradores/jriesgo/parametros/*.json` | Parámetros de corrección; la app los carga sola |
| `pruebas/` | `npm run probar`: pruebas con un Claude, un Codex y un Higgsfield falsos. Correrlas al tocar `server/`, `src/lib/` o `pruebas/`. `npm run laboratorio` abre la app con esos mismos programas falsos (puerto 5190) para probar la interfaz sin gastar ni tocar tus sesiones; su Claude falso hace una producción de demostración de medio minuto (`DEMO=3` la alarga) y deja una muestra de estilo como video |
| `instalador/` · `scripts/empaquetar.mjs` | El instalador de Windows para quien no usa Git (doble clic, requisitos con winget y permiso de administrador solo si faltan, desinstalador en Aplicaciones). `npm run empaquetar` arma el ZIP en `dist-instalador/` con el último commit. Probarlo con `-Prueba -Destino <carpeta temporal>`: sin UAC, accesos ni registro |
| `docs/BITACORA.md` | Registro del proceso (requisito del proyecto) |
| `skills/` | `vendor/` publicable (incluye Hyperframes), `licencias/` de los repos que no la traen en cada skill, `local/` solo en la máquina de cada quien |

## Protocolo cuando jriesgo sube algo
Cada vez que haya commits nuevos de jriesgo (o Santiago lo pida):
1. `git pull` y `npm run revisar` para ver qué cambió y qué se repite.
2. Su trabajo en bruto vive en `colaboradores/jriesgo/`. Lo que sea de Santiago, en `colaboradores/santiago/`. Si subió algo fuera de su carpeta, moverlo ahí o integrarlo, según corresponda.
3. **Integrar** a la app lo que esté listo: parámetros válidos se quedan en `colaboradores/jriesgo/parametros/` (la app ya los lee); código reutilizable pasa a `src/`.
4. **Duplicados:** si repite un proceso o una idea que ya existe (mismo control con otro nombre, mismo paso del flujo, misma función), decirlo con claridad, corregirlo con criterio propio (conservar la versión más completa y clara, unificar nombres) y explicar por qué.
5. Anotar en `docs/BITACORA.md`: fecha, qué subió, qué se integró, qué se repetía y cómo se resolvió.
6. Reportar a Santiago en pocas líneas. No reescribir el trabajo de jriesgo sin dejar constancia en la bitácora.

## Cuidado
- El repositorio es **público**. Nunca subir `.env`, `proyectos/`, `skills/local/` ni nada con llaves o datos personales.
- Skills con licencia comercial o privadas (motion-video-director, las de `synced/`) no se publican.
- No lanzar `claude -p` ni generaciones de Higgsfield para "probar": consumen la cuenta del usuario. Para probar sin gastar: `npm run probar`.
- En desarrollo, Vite no recarga la página al cambiar un archivo de `src/` (importaciones circulares entre `main.js` y las pantallas): recargar a mano. Los cambios de CSS sí se ven al instante.
- Las transiciones de la interfaz respetan «reducir el movimiento» (quedan como un fundido); las muestras de los estilos no, porque son el contenido, y por eso llevan botón de pausa.
- Hyperframes (el programa, en `package.json`) y sus skills deben ser de la misma versión. Si se actualiza uno, también el otro, y se revisa la lista de comandos permitidos en `server/permisos.mjs`.
