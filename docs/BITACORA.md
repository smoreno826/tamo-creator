# Bitácora del proyecto

Registro del proceso de TAMO CREATOR. Lo más reciente va arriba. Cada entrada dice qué se hizo, quién, y qué se decidió.

---

## 2026-12-04 · Promocional corto e instalador para Windows (Santiago, con Claude Code)

Santiago pidió una versión corta del demo para promocionar la app: con el estilo de animación de TAMO STUDIO, la app como producto digital en una computadora, los logos de Claude, Codex, Higgsfield y Hyperframes como el centro del funcionamiento, y un sonido profesional con su carpeta de sonidos, sin repetir. Después, actualizar el repositorio y preparar un ZIP para que un usuario nuevo instale todo, Hyperframes incluido, con el aviso de permiso de Windows.

**Qué se hizo**
- **Promocional de 56 s** (fuera del repositorio, en `video-demo/promo/`, que no se publica): composición de Hyperframes con el lenguaje de animación de TAMO STUDIO, la app dentro de una computadora y los cuatro programas conectados a TAMO CREATOR. Las tomas de la app son del laboratorio (`npm run laboratorio`, el Claude falso) y el tramo acelerado lo dice en pantalla. Voz generada con ElevenLabs, música con licencia de Envato editada sobre sus compases y 73 efectos distintos: 70 de los paquetes de sonidos de Santiago y 3 de Envato. La música baja sola cuando habla la voz. Los créditos dicen de dónde son la música, la voz y los efectos, y que la app no está afiliada a esas marcas.
- **Instalador para Windows** (`instalador/`, `npm run empaquetar`): un ZIP con «Instalar TAMO CREATOR» (doble clic), un `LEEME.txt` y la app. Revisa Node.js 22+, Git y FFmpeg; si falta alguno, lo instala con winget en una sola ventana con permiso de administrador, y solo entonces sale el aviso de Windows. Copia la app a `%LOCALAPPDATA%\Programs\TAMO CREATOR`, corre `npm ci` (Hyperframes 0.9.9), prepara el navegador con el que Hyperframes exporta, pregunta por Claude Code, Codex y Higgsfield, instala las skills sin tocar las que ya existen, crea el acceso y registra la app en Configuración → Aplicaciones con su desinstalador.
- **Lanzador:** el servidor arranca con su ruta completa. Así el lanzador distingue la copia instalada de la del repositorio y, si el servidor abierto es de otra copia, lo cambia por el suyo (solo si confirma que no hay producción ni generaciones). `crear-acceso.ps1 -Quitar` solo quita los accesos de su propia copia.

**Decisiones**
- La app se instala por usuario y sin permiso de administrador. El permiso se pide solo para Node.js, Git o FFmpeg: pedirlo siempre sería pedir de más.
- Actualizar y desinstalar nunca borran `proyectos/` ni `.env`, y solo actúan en una carpeta con la marca `.tamo-instalacion.json` que deja el instalador. En una prueba, robocopy con la ruta completa de `proyectos` en `/XD` borraba los proyectos al actualizar; por nombre los conserva, y así quedó.
- El instalador no corre desde el repositorio (copiaría `.env`, `proyectos/` y `skills/local/`): se prueba desde el ZIP con `-Prueba -Destino <carpeta temporal>`.
- El ZIP solo lleva lo que está en Git y no se sube al repositorio (`dist-instalador/`).

**Pendiente**
- Probarlo en una computadora limpia: la instalación real de Node.js, Git y FFmpeg con winget, el aviso de permiso, los accesos y el registro en Aplicaciones no se ejecutaron en las pruebas.
- Firmar el instalador, para que Windows no muestre «Windows protegió tu equipo».
- Decidir dónde se publica el ZIP (por ejemplo, en Releases de GitHub).

---

## 2026-12-03 · Ejemplos reales de cada tipo, tu propia referencia y storyboard con IA (Santiago, con Claude Code)

Santiago pidió cinco cosas: que las tarjetas de «Tipo de video» tengan ejemplos reales como los estilos (usando su cuenta de Higgsfield para unos 15 s con MAGI-2 y el making-of de ABDUKTION); una opción en «Estilo visual» para subir su propia referencia y que Claude la interprete; que en el Preview la IA pueda escribir el storyboard o las indicaciones por segundo, y de ahí corregir; y arreglar la línea que se salía de la ventana mientras Claude trabaja.

**Qué se hizo**
- **Un ejemplo real por tipo** (`tipos/`, `npm run tipos`): full motion (montaje de muestras de estilo), motion + IA (fondo de seda generado con IA y título con código), tu video + motion (un tramo del making-of de ABDUKTION), tu video editado con IA (un plano real de ABDUKTION y su continuación generada a partir del último cuadro), full IA (una toma de dunas con su prompt en pantalla) y 3D (la T de TAMO en metal, con three.js y Hyperframes). Cada uno dice en pantalla qué es grabado, qué es IA y qué es código. Las miniaturas dibujadas (`src/previews/previews.js`) se quitaron.
- **Tu propia referencia:** una tarjeta más en «Estilo visual». Se suben hasta 3 imágenes o videos; el navegador los reduce (de un video, seis cuadros en una hoja, su duración y un cálculo de cada cuánto cambia de plano) y solo eso se guarda en `referencias/` del proyecto. El brief le pide a Claude que los estudie y escriba `REFERENCIA.md` (paleta, tipografía, composición, textura, ritmo y qué evitar) antes de diseñar.
- **Storyboard con IA** en el Preview: «Todo el storyboard» o «Solo el segundo a segundo». Muestra el modelo, el esfuerzo, el uso estimado con rango y el tiempo, y pide confirmar. Usa la misma ventana de producción (pasos, Detener) y escribe `STORYBOARD.json`; la app lo revisa (`src/lib/storyboard.js`) y lo pone en las escenas, con «Deshacer». Con Codex, por comando.
- **La ventana de producción ya no se desborda:** la línea «Ahora» dice en palabras qué hace Claude («Renderizando el video», «Leyendo BRIEF.md») y el comando completo se queda en la bitácora; la caja ya no crece con una línea larga.

**Créditos de Higgsfield**
- Se generaron tres tomas de 5 s con MAGI-2 a 1080p desde la cuenta de Santiago: dunas, seda y la continuación de ABDUKTION. 12.5 créditos cada una, **37.5 en total**, dentro de los 15 s que autorizó. No se generó nada más.

**Decisiones**
- **El material de ABDUKTION queda público** al subir el repositorio, incluidas las personas que salen en el making-of. Se usa con permiso de Santiago; si alguna toma no debe ser pública, se cambia en `tipos/` antes de subir.
- **La referencia propia no sube el archivo original.** Se prepara en el navegador y el servidor solo acepta JPEG con nombres que hace la app (`propia-xxxxxx.jpg`); al quitar una referencia, se borra del proyecto. Se avisa que el resultado se acerca pero no la iguala y que hay que tener derecho a usarla como inspiración.
- **El storyboard con IA siempre corre protegido** y con esfuerzo entre medio y alto, aunque el proyecto tenga acceso completo o esfuerzo máximo: escribir un storyboard no necesita más.
- **La etiqueta de la muestra 3D** se hizo de 44 px, como las demás («3D · Hecho con código»): la de 28 px no se leía en la tarjeta.

**Pruebas**
- Ocho pruebas nuevas (`pruebas/storyboard.test.mjs`): la revisión de lo que escribe la IA, el encargo, el brief con referencia propia, las palabras junto a la barra, el storyboard con IA de principio a fin, uno roto, cuándo no debe empezar y las referencias guardadas, servidas y borradas. Son 45 y pasan.
- El Claude falso ahora también escribe un storyboard. En el laboratorio se recorrió: los videos de los tipos, subir una imagen y un video como referencia, crear el proyecto, escribir el storyboard con IA, aplicarlo y deshacerlo, y una línea muy larga en la ventana de producción.

**Pendiente**
- Nada de esto se ha probado con el Claude real: ni el storyboard con IA ni la lectura de una referencia propia.
- La app que estaba abierta sigue con el servidor anterior: las rutas nuevas (storyboard con IA y referencias) funcionan al volver a abrirla.
- `three` sigue en `package.json` aunque la interfaz ya no lo usa (la muestra 3D lo carga en su composición). Se puede quitar.
- El ejemplo 3D carga three.js desde un CDN con la versión fija, como las muestras de estilo cargan GSAP: `npm run tipos` necesita internet.

---

## 2026-12-03 · Estilos con video, ventana de producción, correcciones sin terminal y bienvenida (Santiago, con Claude Code)

Santiago probó la app y pidió seis cosas: una base de estilos con buenas referencias (las miniaturas dibujadas «estaban horribles») tomando ideas de bibliotecas como prompt-motion.com; que los estilos se vean en video; que al producir la app se enfoque en una sola ventana con barra de avance, tiempo restante y pasos; transiciones entre pantallas; que las correcciones no obliguen a abrir la terminal; y consejos y advertencias antes de empezar, incluido lo que implica darle acceso completo al agente.

**Qué se hizo**
- **Base de 12 estilos** (`src/data/estilos.js`): tipografía cinética, editorial, producto e interfaz, datos y gráficas, diagrama técnico, geométrico, gradiente líquido, partículas, neón, retro VHS, cromo Y2K y collage de papel. Cada uno tiene dirección de arte (paleta, tipografía, cámara, ritmo, qué evitar y técnica), un prompt de imagen y uno de video para Higgsfield.
- **Muestras en video.** Cada estilo tiene una animación propia de 6 s en ciclo, hecha con Hyperframes (`estilos/<id>/index.html`). `npm run estilos` las renderiza en la computadora y deja en `public/estilos/` el video, la portada y una hoja de seis cuadros. Se reproducen solas en las tarjetas del paso «Estilo visual», en Inicio y de fondo en el storyboard; hay un botón para pausarlas y la app recuerda la elección.
- **El agente recibe el estilo completo:** el brief incluye la dirección de arte y la hoja de cuadros de la muestra elegida, como guía y no como plantilla.
- **Ventana de producción** (`src/views/foco.js`): al lanzar, la app muestra solo esa producción, con porcentaje, tiempo transcurrido, cuánto falta (estimado con rango) y la lista de pasos de Claude. El menú y el resto de la app quedan bloqueados hasta que termine o se detenga. Desde ahí se le responde a Claude y se detiene.
- **Los pasos son los de Claude:** el servidor lee su lista de tareas en los dos formatos que usa Claude Code (`TodoWrite` y `TaskCreate`/`TaskUpdate`). Si Claude no hace lista, la app muestra sus propias fases (leer, construir, revisar, exportar).
- **Correcciones desde la app:** en Revisión, «Revisar y mandar» enseña el costo estimado y los permisos, pide confirmar y lanza a Claude con `CORRECCIONES-vNN.md`. Al terminar, la versión nueva se selecciona sola. Con Codex sigue siendo un comando en la terminal.
- **Antes de empezar** (`src/views/bienvenida.js`): la primera vez se abren seis consejos y advertencias (tus cuentas, el esfuerzo, las rondas de corrección, el preview, el audio y cómo detener) y la elección del nivel de acceso. Queda disponible desde Inicio.
- **Nivel de acceso:** «Protegido» (lo de siempre: la carpeta del proyecto, Hyperframes y FFmpeg) o «Acceso completo» (Claude deja de pedir permiso). Se elige en la bienvenida y en el paso «Cuenta, modelo y costo», con lo que tiene a favor y en contra.
- **Transiciones** entre pantallas y entre pasos del asistente (View Transitions), cortas y con dirección: avanzar entra por la derecha y regresar por la izquierda.

**Decisiones**
- **No se copió nada de prompt-motion.com.** Sus prompts y videos son de sus autores. Se tomó la idea de organizar por categorías y de escribir cada prompt como dirección, estructura y construcción; los textos, los prompts y los videos son propios. El README enlaza la página como inspiración.
- **Las muestras se reproducen aunque el sistema pida reducir el movimiento.** En la computadora de Santiago, Windows tiene apagados los efectos de animación, y por eso al principio no se movía nada. La muestra es el contenido que se vino a comparar, no un adorno; a cambio siempre hay un botón de pausa. Las transiciones de la interfaz sí respetan ese ajuste: quedan como un fundido corto.
- **El tiempo restante es un estimado, y se dice.** Sale de la duración, el modelo y el esfuerzo, y se afina con el avance real. Siempre se muestra como rango.
- **El acceso completo se confirma aparte en cada producción** y el servidor lo rechaza si la confirmación no coincide con lo que se mostró. No afloja los bloqueos: siguen prohibidos Higgsfield, publicar y escribir en las carpetas de material y sonidos. Se avisa que en ese modo no se pueden garantizar al 100 %, porque el bloqueo de comandos es por texto. Al responderle a Claude se vuelve al modo protegido.

**Pruebas**
- Tres pruebas nuevas: la lista de pasos en sus dos formatos, el acceso completo y las correcciones desde la app. Son 37 en total y pasan.
- El Claude falso del laboratorio ahora hace una producción de demostración de medio minuto: cumple una lista de pasos y deja una muestra de estilo como video. Con eso se revisó todo el recorrido en escritorio y en móvil: bienvenida, estilos, preview, lanzar, ventana de producción, detener, revisar, mandar correcciones y la versión nueva.
- Las transiciones se revisaron con un navegador sin el ajuste de reducir movimiento.
- Todo se trabajó en una copia aparte mientras Santiago probaba la app, y se pasó a la carpeta principal cuando terminó.

**Pendiente**
- Nada de esto se ha probado con una producción real del modelo.
- ~~Las miniaturas del paso «Tipo de video» siguen siendo dibujos en vivo~~ (resuelto en la entrada de arriba).
- El acceso completo con Codex usa las opciones de su versión 0.172.0, que no se han ejecutado.
- El verde se usa también para «listo» y «sesión iniciada», aunque la identidad lo reserva para «corrección». Falta decidir si se cambia.
- En desarrollo, Vite no recarga la página al cambiar un archivo de `src/` (hay importaciones circulares entre `main.js` y las pantallas): hay que recargar a mano.

---

## 2026-12-02 · Iniciar y cerrar sesión desde la app (Santiago, con Claude Code)

Santiago pidió que iniciar sesión fuera más intuitivo y fácil de entender, y poder cerrar la sesión de cada herramienta. Antes, la app solo decía «corre `claude auth login` en una terminal».

**Qué se hizo**
- La sección **Conexiones** ahora se llama **Cuentas**. Arriba dice qué hace falta para producir (un agente con sesión, Higgsfield solo para IA, Hyperframes y FFmpeg) y marca lo que ya está listo.
- Cada herramienta tiene un botón **Iniciar sesión** con tres pasos: presionarlo, entrar con tu cuenta en la página oficial que se abre en el navegador y volver a la app. La app lo detecta sola y avisa cuando ya hay sesión. Mientras espera, muestra el tiempo, un botón para cancelar y, si el navegador no se abrió, el enlace oficial (Codex y Higgsfield) o el comando para la terminal.
- Si inicias sesión desde la terminal, el botón **Ya inicié sesión** lo comprueba.
- **Cerrar sesión** siempre pide confirmar y explica qué deja de funcionar. Para Claude aclara que la app de Claude de escritorio tiene su propia sesión y no se cierra.
- Si al producir falta una sesión, la misma caja aparece en el panel de producción, y la revisión se repite sola al terminar.
- Lo hace el programa oficial de cada servicio (`claude auth login`, `codex login`, `higgsfield auth login` y sus `logout`). TAMO CREATOR nunca ve contraseñas ni llaves.

**Cuidados**
- Solo se dice «Sesión iniciada» o «cerraste la sesión» después de comprobarlo con una consulta gratuita.
- No se puede cerrar ni cambiar la sesión de Claude mientras produce, ni la de Higgsfield mientras genera.
- Solo se muestran enlaces de la página oficial (openai.com, higgsfield.ai). El que imprime Claude Code no se muestra porque es para pegar un código en la terminal.
- Cancelar detiene de verdad el programa que esperaba, y si nadie termina en 10 minutos se cancela solo.
- Higgsfield sin internet ya no se confunde con «sin sesión»: la app dice que no pudo comprobarlo.
- Codex ahora también dice si tiene sesión, así que su indicador del menú ya puede ponerse en verde.

**Pruebas**
- Hay un Codex falso y los programas falsos saben iniciar y cerrar sesión sin abrir el navegador. Siete pruebas nuevas: 34 en total, y pasaron 3 veces seguidas.
- `npm run laboratorio` abre la app con esos programas falsos para revisar la interfaz. Así se revisó en escritorio y en móvil. El inicio de sesión real no se probó para no tocar las cuentas de Santiago.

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
