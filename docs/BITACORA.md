# Bitácora del proyecto

Registro del proceso de TAMO CREATOR. Lo más reciente va arriba. Cada entrada dice qué se hizo, quién, y qué se decidió.

---

## 2026-11-30 · Revisión antes del primer video real (Santiago, con Claude Code)

Santiago autorizó un video real de 6 segundos. Antes de gastar, se revisaron la sesión de Claude Code y los límites del plan. Aparecieron dos problemas, así que **el video todavía no se produce**:

- **Claude Code no tenía una sesión iniciada en la computadora.** Es distinta de la sesión de la app de Claude. La producción habría fallado, pero TAMO CREATOR mostraba a Claude como «Conectado» porque solo comprobaba que estuviera instalado.
- **El gasto que se le informó a Santiago no correspondía a su cuenta.** Se calculó para una ventana de 5 horas, pero hay planes que solo tienen límites semanales. El estimador todavía no los incluye, así que en esos casos su porcentaje no sirve.

**Qué se corrigió**
- La app comprueba la sesión de Claude Code con una consulta gratuita (`claude auth status`). Si no hay sesión, no empieza y explica cómo iniciarla. Si no puede comprobarla, lo dice.
- En el menú, verde significa que la sesión se comprobó. Ámbar significa que el programa está instalado, pero la app no puede comprobar su sesión (por ahora, siempre pasa con Codex).
- Si la app se abre desde otra sesión de Claude, la producción ya no hereda sus variables. Podían cambiarle la cuenta, el esfuerzo o la conexión.
- Cada producción guarda el gasto que reporta Claude (tokens por modelo y costo equivalente de API) para calibrar el estimado.
- Se agregó una prueba. Ya son 27, y pasaron 5 veces seguidas.

**Pendiente**
- Iniciar sesión en Claude Code, confirmar el gasto con Santiago y producir el video. El proyecto ya está preparado.
- Adaptar el estimador a los planes con límites semanales.

---

## 2026-11-30 · Versión 0.2: corregir lo que impedía producir (Santiago, con Claude Code)

jriesgo aceptó la invitación y ya puede subir cambios. Todavía no ha subido nada.

Antes de agregar funciones, se revisó la versión 0.1 sin gastar ninguna cuenta. Aparecieron 7 fallas, y Santiago pidió corregirlas.

| # | Qué fallaba | Cómo quedó |
| --- | --- | --- |
| 1 | **Detener no detenía a Claude.** Solo cerraba la terminal intermedia, y la app permitía iniciar otra producción encima. Al cerrar la ventana, Claude seguía sin que se viera. | Claude se abre sin una terminal de por medio. Detener cierra todo lo que abrió y lo comprueba antes de liberar el lugar. Solo hay una producción a la vez, visible en todas las pantallas. Si se cierra el servidor, Claude también se detiene. |
| 2 | **Claude no tenía permiso para exportar** ni acceso a las carpetas de sonidos y grabaciones. | Cada proyecto tiene su lista de permisos (`.tamo/permisos.json`). Puede usar Hyperframes y FFmpeg, y las carpetas del usuario son de solo lectura. La app muestra todo esto antes de empezar. |
| 3 | **No se podía aprobar el gasto de Higgsfield.** | El agente trabaja sin la sesión de Higgsfield y solo propone. La app muestra el costo que da Higgsfield y genera únicamente lo aprobado. También se le puede responder a Claude desde la app. |
| 4 | **El comando de la terminal dañaba los acentos** y solo servía en PowerShell. | El agente abre el archivo por su cuenta. El comando es el mismo en Windows, macOS y Linux, y permite conversar. |
| 5 | **Codex no recibía el esfuerzo elegido** y probablemente no podía guardar archivos. | Recibe ambos. Las opciones se revisaron en el código oficial de Codex 0.172.0. |
| 6 | **Una instalación nueva no tenía la skill de Hyperframes**, y el instalador aceptaba una versión de Node demasiado antigua. | Hyperframes 0.9.9 y sus 4 skills vienen con la app. Las skills también se instalan para Codex. Se pide Node 22. |
| 7 | **Las correcciones se mezclaban entre versiones** y los ajustes se podían aplicar dos veces. | Cada versión tiene sus correcciones, ajustes, capturas y archivo (`CORRECCIONES-v01.md`). |

**También se corrigió**
- Cada video cargaba la guía para desarrollar la app (`CLAUDE.md`), lo que podía confundir a Claude y gastaba de más. Al usar la lista de permisos, ya no se carga.
- Si la app pierde la conexión con su servidor, ya no afirma que Claude sigue trabajando: dice que no puede comprobarlo. También avisa si quedó abierto un servidor de una versión anterior.
- El acceso directo de Windows reinicia un servidor desactualizado. Solo lo hace si este confirma que no hay una producción ni generaciones de Higgsfield en curso, o si es de una versión que no tenía esa consulta. Ante cualquier duda, no lo toca.
- El servidor solo acepta órdenes de su propia página, porque ahora puede gastar créditos.
- `undici`, una pieza interna de Hyperframes, tenía alertas de seguridad. Se usa una versión corregida (`overrides` en `package.json`) y `npm audit` ya no marca alertas.
- `npm run skills` ya no borra de `skills/vendor/` las skills que no tenga quien lo corre.
- El README tenía mal escrito el comando para crear el acceso directo.
- El preview empezaba en negro y la pantalla se salía un poco en celular.

**Decisiones**
- **Cerrar la ventana no detiene a Claude.** Si lo hiciera, un cierre accidental podría desperdiciar una producción casi terminada. A cambio, el navegador normalmente pide confirmar y Detener está siempre visible.
- **La app, y no el agente, envía las generaciones.** Así se genera exactamente lo que se cotizó. Cada cotización sirve una vez, el número de trabajo se guarda en cuanto llega y nunca se repite un envío. Esperar y descargar sí se puede repetir, porque no cuesta.
- **Las carpetas del usuario no se agregan como carpetas de trabajo.** Solo se da permiso de lectura: si la regla falla, Claude no puede abrirlas, pero tampoco modificarlas.
- **Límite que no se puede garantizar:** FFmpeg corre con los permisos del usuario, y en el modo libre Claude ejecuta su propio código. La app lo dice antes de empezar.
- **Skills de Hyperframes:** sus 220 archivos se compararon con la versión oficial 0.9.9 y son idénticos. Su licencia Apache 2.0 permite publicarlas y se incluye con cada una. Se fijó la misma versión del programa para que coincidan.

**Cómo se probó, sin gastar**
- `npm run probar`: 26 pruebas con un Claude y un Higgsfield falsos. La versión final pasó 5 veces seguidas y también en una instalación nueva. Estas pruebas descubrieron tres fallas del código nuevo, ya corregidas:
  - en Windows, guardar mientras la pantalla leía el mismo archivo podía fallar y perder el número de una generación pagada;
  - preparar el catálogo de modelos dos veces a la vez podía impedir que empezara el video;
  - si se cerraba la app, no siempre quedaba guardado que la conversación podía continuar.
- **Recorrido completo:** servidor, Claude Code 2.1.314 y Hyperframes reales. Claude trabajó sin la sesión del usuario, con una llave falsa y conectado a un programa local que simulaba las respuestas del modelo. Exportó un MP4 de 1080×1080, 30 fps y 10 s. Detener tardó unos 0.3 s y no quedó ningún proceso.
- **Pantallas:** se revisaron con herramientas falsas. Así se encontró y corrigió que la barra siguiera diciendo «Claude está trabajando» después de detenerlo. También se encontró que una toma pagada dejaba de esperarse al aprobar otra ronda. Se corrigió y ahora tiene su propia prueba.
- **Instaladores:** se probaron desde cero en Windows, simulando las instalaciones globales. El de macOS y Linux solo se probó con Git Bash en Windows.
- **Acceso directo:** se probó en 12 casos con una copia aislada. La prueba descubrió que podía reiniciar el servidor durante una producción si no entendía su respuesta. Ya está corregido.
- **Sin explicación confirmada:** una exportación del laboratorio falló porque no encontró una fuente. La prueba anterior también falló al exportar, pero no se guardó el motivo. En ambas se compartía toda la memoria temporal de Hyperframes. Después hubo 9 exportaciones correctas y no se pudo repetir el error.

**Pendiente**
- Un video corto con el modelo real (gasta uso de Claude) y una generación pagada de Higgsfield. Ambos necesitan permiso de Santiago.
- Probar Codex y los instaladores en una Mac y en Linux.
- Leer las skills de cada usuario y mostrar sus opciones, la idea central del proyecto.
- Preguntas según el tipo de video, un preview con el contenido de cada escena y un botón para mandar las correcciones.
- Parámetros definitivos de jriesgo, con vista en vivo sobre el video.
- Elegir la carpeta de sonidos con un botón y ver en la app cómo editarlos.
- Ejemplos para comparar modelos y esfuerzos. Estimado calibrado, con límites semanales y costo de API en dinero.
- En Conexiones, comprobar también la sesión de Claude y Codex. Conectar la llave de API de Higgsfield: hoy no se usa.
- Integrar automáticamente lo que suba jriesgo.

---

## 2026-11-23 · Repositorio público y acceso directo (Santiago, con Claude Code)

- Repositorio publicado en github.com/smoreno826/tamo-creator. Se invitó a `jriesgo-stack` con permiso de escritura; nadie más puede editar.
- Los commits usan la dirección privada de GitHub para no exponer el correo personal en un repo público.
- `scripts/crear-acceso.ps1` genera el icono (la T y su barra) y crea el acceso en el menú Inicio y el escritorio. `scripts/abrir.ps1` enciende el servidor si no está corriendo y abre la app en ventana propia.
- Detalle encontrado al probar: en Windows PowerShell, `localhost` tarda unos 2 s en resolverse; el lanzador revisa el servidor por `127.0.0.1` para no dar un falso "apagado".

---

## 2026-11-23 · Primera versión de la app (Santiago, con Claude Code)

**Qué se construyó**
- Servidor local y app web con la identidad de TAMO STUDIO (carbón, ámbar, crema, Poppins, IBM Plex Mono, esquinas rectas). Los tokens se tomaron del sitio tamostudio.mx.
- **Asistente de 7 pasos**: tipo de video (6 caminos con miniatura animada), formato y duración, estilo visual (8 estilos), contenido, audio, cuenta/modelo/costo, resumen.
- **Preview**: storyboard interactivo con reproductor, marcado en pantalla como "no es tu video final". Se arma con una plantilla local, sin gastar uso de ninguna cuenta.
- **Revisión**: línea de tiempo, avance cuadro por cuadro, trazo sobre el video (círculo, trazo libre, flecha), nota "Corrección es:" unida a la marca con una línea verde. Al guardar se generan `CORRECCIONES.md` y una captura por corrección.
- **Estimador de gasto** por modelo, esfuerzo, plan y rondas de corrección, con rango y calibración.
- **Conexiones**: detecta Claude Code, Codex, Higgsfield, Hyperframes y FFmpeg.
- Instaladores para Windows y macOS/Linux, y copia de skills.

**Decisiones**
- La app no guarda llaves ni llama APIs de pago. Todo pasa por las herramientas con sesión del usuario.
- Las miniaturas de ejemplo son animaciones dibujadas en vivo (canvas y three.js). No se usó video de internet para no depender de material de terceros.
- El estimado de gasto se presenta como estimación propia con rango. Ningún proveedor publica cuántos tokens da cada plan; los supuestos están escritos en `src/lib/estimador.js`.
- **Skills:** el repositorio es público, así que solo se publican las de licencia abierta (`skills/vendor/`). Todas las demás quedan en `skills/local/`, fuera de GitHub. Motivo: `motion-video-director` tiene licencia comercial de un solo usuario que prohíbe redistribuirla, y varias más no declaran permiso.
- Los parámetros de corrección se cargan desde archivos JSON en `colaboradores/jriesgo/parametros/`, para que jriesgo los aporte sin tocar la interfaz. Mientras no haya ninguno, la app muestra un ejemplo marcado como tal.

**Pendiente**
- Parámetros definitivos de jriesgo.
- Una corrida real de punta a punta lanzando Claude Code desde la app.
- Lanzamiento automático con Codex (hoy es manual, con el comando que da la app).
- Mostrar el costo en créditos de Higgsfield dentro de la app (hoy lo pide el agente antes de generar).

---

## Plantilla para integraciones

```
## AAAA-MM-DD · Integración de lo que subió <persona>

**Qué subió:** archivos y propósito.
**Qué se integró:** a dónde fue cada cosa.
**Qué se repetía:** con qué chocaba y cómo se resolvió (qué versión se conservó y por qué).
**Pendiente / preguntas para la otra persona:**
```
