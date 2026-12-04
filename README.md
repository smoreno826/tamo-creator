# TAMO CREATOR

**Tú diriges. Tu agente produce.**

App local para crear motion graphics, video con IA generativa y animación 3D con **tus propias cuentas**. TAMO CREATOR no cobra, no tiene cuenta propia y no guarda llaves: usa las herramientas donde tú ya iniciaste sesión.

| Para | Usa |
| --- | --- |
| Dirigir y producir | Claude Code **o** Codex |
| Motion graphics | Hyperframes (obligatorio con Codex, opcional con Claude) |
| IA generativa | Tu cuenta de Higgsfield |
| 3D | three.js |

Proyecto final de Inteligencia Artificial. Identidad visual de [TAMO STUDIO](https://tamostudio.mx).

## El problema que resuelve
Las skills para crear video existen, pero casi nadie sabe qué hay dentro ni qué opciones tenían. Un agente rara vez te pregunta qué estilo prefieres, y cuando algo no te gusta tienes que describir con palabras dónde está el problema.

TAMO CREATOR hace cuatro cosas:

1. **Pregunta antes de producir.** Qué tipo de video, formato, estilo y audio. Cada estilo se ve en movimiento: una muestra en video, su dirección de arte y sus prompts.
2. **Te deja ver antes de gastar.** Un storyboard interactivo que dice claramente que no es el video final.
3. **Te enseña el avance mientras produce.** Una sola ventana con la barra de avance, cuánto falta (estimado, con rango) y la lista de pasos que Claude va cumpliendo.
4. **Corrige señalando.** Te mueves por el video, encierras lo que no te gustó y escribes el cambio. El agente recibe el segundo exacto, la zona y una captura. Con Claude se manda desde la app, sin abrir la terminal.

## Lo que te decimos y otros no
- **El audio generado por IA suena genérico y repetitivo.** Recomendamos tu carpeta de sonidos; tu agente te dice cómo editarlos.
- **El modelo más caro no garantiza un buen video.** Lo que más cambia el resultado es el esfuerzo con el que trabaja.
- **Cuánto de tu plan se va.** Un estimado con rango antes de lanzar, incluidas las rondas de corrección. Es una estimación nuestra, no un dato oficial, y se calibra con tu uso real. **Todavía no incluye todos los planes ni los límites semanales:** si tu plan no aparece o no tiene ventana de 5 horas, ese porcentaje no te sirve. Revisa tu uso real en Claude.
- **Cuántos créditos cuesta la IA generativa.** Es el precio que da Higgsfield, antes de generar. Tú eliges qué aprobar.
- **Qué puede hacer Claude en tu computadora.** Lo ves antes de empezar, incluidos los límites que no podemos garantizar.
- **Darle acceso completo a tu agente mejora el resultado, y tiene su contraparte.** Deja de pedirte permiso y resuelve más cosas solo, pero puede modificar o borrar archivos fuera del proyecto, instalar programas y gastar más uso. Tú eliges el nivel; la app te lo explica antes y te lo vuelve a preguntar en cada producción.

## Instalación

### Windows, con el instalador (sin Git ni terminal)

1. Consigue el ZIP `TAMO-CREATOR-<versión>-Windows.zip`. Desde el repositorio se arma con `npm run empaquetar` y queda en `dist-instalador/`.
2. Extráelo (clic derecho → «Extraer todo…») y da doble clic en **Instalar TAMO CREATOR**.
3. Sigue los pasos de la ventana. El instalador:
   - revisa Node.js 22 o superior, Git y FFmpeg. Si falta alguno, lo instala con winget, y **solo entonces** Windows muestra su aviso de permiso de administrador (una vez);
   - copia la app a `%LOCALAPPDATA%\Programs\TAMO CREATOR`, solo para tu usuario, e instala sus piezas, Hyperframes incluido, con el navegador con el que exporta;
   - te pregunta si instala Claude Code, Codex y Higgsfield, copia las skills incluidas sin tocar las tuyas, crea el acceso con logotipo en el menú Inicio y registra la app en **Configuración → Aplicaciones**, desde donde se desinstala.

No inicia sesión por ti, no ve tus contraseñas, no guarda llaves y no gasta créditos. Como no tiene firma digital, Windows puede mostrar «Windows protegió tu equipo»: elige «Más información» → «Ejecutar de todas formas». Para actualizar, instala el ZIP nuevo encima: tus proyectos y tu `.env` se quedan. Al desinstalar también se quedan, y Node.js, Git, FFmpeg y los programas de cada servicio siguen instalados.

### Con Git (para desarrollar, también en macOS y Linux)

Necesitas [Node.js 22 o superior](https://nodejs.org) (lo pide Hyperframes) y Git.

**Windows**
```powershell
git clone https://github.com/smoreno826/tamo-creator.git
cd tamo-creator
powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1 -Todo -Skills
```

**macOS / Linux**
```bash
git clone https://github.com/smoreno826/tamo-creator.git
cd tamo-creator
bash scripts/instalar.sh --todo --skills
```

El instalador revisa tu equipo e instala la app, que ya incluye Hyperframes.
- Con `-Todo` (`--todo`) también instala lo que falte de Claude Code, Codex y Higgsfield, y prepara el navegador con el que Hyperframes exporta. En Windows también instala Git y FFmpeg. En macOS y Linux te dice cómo instalar FFmpeg.
- Con `-Skills` (`--skills`) instala las skills incluidas para Claude Code y Codex, **sin tocar las que ya tengas**. También puedes hacerlo después con `npm run instalar-skills`.

La primera vez que abres la app ves **Antes de empezar**: seis consejos y advertencias (tus cuentas, el esfuerzo, las rondas de corrección, el preview, el audio y cómo detener) y la elección de cuánto acceso le das a tu agente. Queda disponible desde Inicio, en «Consejos antes de empezar».

Después ve a **Cuentas**. Ahí inicias sesión **con tus cuentas**, una sola vez, con un botón por herramienta: se abre la página oficial del servicio en tu navegador, entras y aceptas, y la app lo detecta sola. Tu contraseña solo se escribe en esa página: TAMO CREATOR nunca la ve. Desde ahí también puedes cerrar cada sesión.

Si lo prefieres, también puedes hacerlo desde una terminal:

```
claude auth login       # hace falta aunque ya uses la app de Claude
codex login             # si usas Codex
higgsfield auth login   # si vas a usar IA generativa
```

**Si ya tenías la app**, después de cada `git pull` corre `npm install` y `npm run instalar-skills`. Luego ciérrala y vuelve a abrirla. El acceso directo de Windows reinicia el servidor si quedó abierta una versión anterior, pero nunca durante una producción ni mientras se genera algo en Higgsfield. Si la abriste con `npm run dev`, reinícialo tú.

## Uso

```
npm run dev
```

Abre <http://localhost:5180>. La app solo escucha en tu computadora y solo acepta órdenes de su propia página.

### Abrirla como cualquier programa (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\crear-acceso.ps1
```

Crea un acceso con el logotipo en el menú Inicio y en el escritorio. Después basta presionar la tecla Windows, escribir **TAMO CREATOR** y dar Enter: enciende el servidor si hace falta y abre la app en su propia ventana. Si está abierto el servidor de otra copia de la app (por ejemplo, la instalada con el ZIP), lo cambia por el de esta, salvo que esté produciendo o generando algo. Para quitarlo, el mismo comando con `-Quitar`: solo quita los accesos que abren esa copia.

| Pantalla | Qué haces |
| --- | --- |
| **Antes de empezar** | Lees los consejos y advertencias, y eliges con cuánto acceso empiezan tus proyectos |
| **Crear** | Respondes 7 pasos: tipo (cada uno con un ejemplo real en video), formato, estilo (12, cada uno con su muestra en video, o tu propia referencia), contenido, audio, cuenta/modelo/acceso/costo, resumen |
| **Preview** | Editas el storyboard y lo reproduces. Si quieres, Claude lo escribe primero (todo o solo el segundo a segundo) y tú lo corriges. Desde aquí produces, le respondes a Claude y apruebas la IA generativa |
| **Revisión** | Marcas correcciones sobre el video y ajustas parámetros. Cada versión tiene los suyos. Con Claude, las mandas desde aquí |
| **Cuentas** | Inicias y cierras sesión en Claude Code, Codex y Higgsfield con un botón y pasos claros. También ves qué falta instalar |

### Producir

| | Desde tu terminal | Desde la app (solo Claude) |
| --- | --- | --- |
| Cómo | Copias dos comandos. Son los mismos en Windows, macOS y Linux | Confirmas y presionas **Producir ahora** |
| Permisos | El agente te pregunta cuando necesita algo más | Según el acceso que elegiste (abajo). Lo ves en una lista antes de confirmar |
| Avance | Lo que escriba el agente en la terminal | Barra de avance, cuánto falta (estimado) y la lista de pasos de Claude |
| Preguntas | Le respondes en la conversación | Le respondes en la app y sigue en la misma conversación |
| Correcciones | Copias el comando de cada ronda | **Revisar y mandar**, desde la pantalla de Revisión |
| Detener | Desde la terminal | **Detener**, siempre a la vista en la ventana de producción |

- **Mientras Claude trabaja, la app se enfoca en esa producción.** Una sola ventana muestra el porcentaje, el tiempo transcurrido, cuánto falta y los pasos que va cumpliendo, y no deja crear ni lanzar nada más hasta que termine o lo detengas. El tiempo restante es un estimado con rango: sale de la duración, el modelo y el esfuerzo, y se afina con el avance real.
- **Detener** cierra Claude y lo que haya abierto, y solo te avisa que se detuvo cuando lo comprueba.
- **Si cierras la ventana, Claude sigue trabajando.** El navegador normalmente te pide confirmar antes de cerrarla. Al volver, ves su avance y el botón Detener. Si se cierra el servidor de la app, Claude también se detiene.
- **Solo hay una producción a la vez**, para no gastar doble.
- **Las correcciones también se producen desde la app** (con Claude): marcas, escribes los cambios, revisas el costo estimado y confirmas. Con Codex se siguen mandando con un comando en la terminal.

#### Cuánto acceso le das

| | Protegido (recomendado para empezar) | Acceso completo |
| --- | --- | --- |
| Qué puede hacer | Trabajar en la carpeta del proyecto, con Hyperframes y FFmpeg | Usar cualquier programa, instalar lo que le falte y buscar en internet, sin pedirte permiso |
| A favor | Tus archivos quedan a salvo y sabes exactamente qué puede hacer | Suele lograr mejores resultados: no se atora y resuelve solo lo que le falta |
| En contra | Si necesita otra herramienta, se bloquea y el resultado puede salir más limitado | Puede modificar o borrar archivos fuera del proyecto, instalar programas y gastar más uso |

Con acceso completo la app mantiene sus bloqueos (tus carpetas de material y sonidos, gastar créditos de Higgsfield, publicar el video), pero **no se pueden garantizar al 100 %**: un comando hecho a propósito podría saltárselos. Úsalo solo si tienes respaldo de tus archivos importantes. Se confirma aparte antes de cada producción, y la app nunca lo activa por su cuenta.
- **Tus carpetas de sonidos y grabaciones son de solo lectura** para las herramientas de Claude. FFmpeg corre con los permisos de tu usuario y técnicamente podría guardar archivos en otra carpeta. En el modo «Dejárselo a Claude», Claude ejecuta código que él mismo escribe y podría saltarse estos límites.

### Estilos y sus muestras
El paso «Estilo visual» tiene 12 estilos. Cada uno trae:

- **Una muestra en video** que se reproduce sola en su tarjeta (hay un botón para pausarlas, y la app recuerda tu elección).
- **Su dirección de arte:** paleta, tipografía, cámara, ritmo y qué evitar. Es lo que recibe tu agente en el brief, junto con seis cuadros de la muestra.
- **Dos prompts para IA generativa** (imagen y video), para que lo que generes en Higgsfield combine con el estilo.

Las muestras son animaciones propias hechas con Hyperframes (`estilos/<id>/index.html`); `npm run estilos` las vuelve a renderizar en tu computadora, sin usar ninguna cuenta. La organización por categorías y la forma de escribir los prompts se inspiran en bibliotecas como [prompt-motion.com](https://prompt-motion.com/), pero los textos, los prompts y los videos son de TAMO CREATOR: no se copió material de terceros.

### Tu propia referencia
Si ningún estilo te convence, la última tarjeta deja subir hasta 3 imágenes o videos con el look que buscas. La app los prepara en tu computadora (de un video guarda seis cuadros, su duración y un cálculo aproximado de cada cuánto cambia de plano) y solo eso se guarda en la carpeta del proyecto, en `referencias/`. Antes de diseñar, Claude los estudia y escribe en `REFERENCIA.md` la paleta, la tipografía, la composición, la textura y el ritmo que entendió, para que lo revises.

Es una guía: no copia logotipos, personajes, fotos ni textos de tu referencia, y el resultado se acerca pero no la iguala (depende del modelo y del esfuerzo). Claude no ve un video en movimiento: el ritmo lo deduce de los cuadros, del cálculo de cortes y de lo que escribas. Usa referencias que tengas derecho a usar como inspiración.

### Un ejemplo real de cada tipo de video
Las tarjetas del paso «Tipo de video» reproducen un ejemplo de cada camino: motion graphics hechos con código, tomas generadas con IA y material grabado. Están en `tipos/` (qué es cada una y sus reglas, en [`tipos/README.md`](tipos/README.md)); `npm run tipos` las vuelve a armar en tu computadora sin usar ninguna cuenta. Las tomas de IA se generaron una sola vez con MAGI-2 en Higgsfield y quedaron guardadas en el repositorio. El material grabado es del making-of de ABDUKTION, de TAMO STUDIO.

### Storyboard con IA
En el Preview puedes pedirle a Claude que escriba el storyboard: **todo** (cuántas escenas, su orden, duración, texto y el segundo a segundo) o **solo el segundo a segundo** de las escenas que ya decidiste. Antes de empezar ves el modelo, el esfuerzo (entre medio y alto: escribir no pide más), cuánto uso de tu cuenta gasta más o menos y cuánto tarda, todo como estimado, y lo confirmas.

Corre en modo protegido y en la misma ventana de producción, con su botón Detener. Solo escribe `STORYBOARD.json`: no construye el video, no renderiza y no genera imágenes. La app revisa lo que escribió y lo pone en las escenas para que lo corrijas; «Deshacer» te regresa a las tuyas. Con Codex, guardas el encargo, lo pides con un comando y luego lo cargas.

### IA generativa con tu aprobación
El agente **propone, pero no puede gastar**: cuando lo inicias con la app o con sus comandos, trabaja sin tu sesión de Higgsfield. Con Codex, esta protección todavía no se ha probado, y el modo «Dejárselo a Claude» tiene la excepción que se explica arriba.

1. El agente escribe lo que quiere generar en `GENERACIONES.json` y termina su turno.
2. Tú consultas el costo. Lo da Higgsfield y no genera nada. Si la propuesta usa archivos tuyos, la app te dice antes cuáles se subirán a tu cuenta.
3. Eliges qué aprobar, con el total y tu saldo a la vista.
4. La app genera exactamente lo que se cotizó y lo descarga en `assets/ia/`. No repite envíos por su cuenta: si uno no se confirma, te avisa para que revises tu historial en Higgsfield.

### Archivos de cada proyecto
Cada proyecto vive en `proyectos/<nombre>/` (no se sube a GitHub):

```
BRIEF.md               fuente de verdad: qué se hace y el storyboard aprobado
PROMPT.md              el encargo para el agente
STORYBOARD.md          el encargo para que la IA escriba el storyboard (si lo pides)
STORYBOARD.json        lo que escribió; la app lo revisa y lo pone en el Preview
referencias/           los cuadros del estilo elegido o los de tu propia referencia
REFERENCIA.md          lo que Claude entendió de tu referencia (si subiste una)
CORRECCIONES-v01.md    lo que marcaste en v01, con tiempos y zonas (un archivo por versión)
correcciones/          las capturas de cada versión, con tu trazo
GENERACIONES.json      lo que el agente propone generar, mientras lo revisas
assets/ia/             lo que aprobaste y ya se generó
exports/               v01.mp4, v02.mp4… (se le pide al agente que nunca sobrescriba)
.tamo/                 permisos, avance y generaciones (lo administra la app)
```

## Estructura del repositorio

```
server/            servidor local
  procesos.mjs     abrir y detener programas
  permisos.mjs     qué puede hacer Claude en cada proyecto
  agente.mjs       poner a trabajar a Claude, responderle y detenerlo
  higgsfield.mjs   cotizar, aprobar y descargar IA generativa
  cuentas.mjs      iniciar y cerrar sesión con el programa oficial de cada herramienta
src/               la app (datos, pantallas, miniaturas, estimador)
  data/estilos.js  la base de estilos: dirección de arte y prompts
estilos/           las muestras animadas de cada estilo (composiciones de Hyperframes)
public/estilos/    esas muestras ya renderizadas: video, portada y hoja de cuadros
tipos/             el ejemplo de cada tipo de video (Hyperframes, tomas de IA y material grabado)
public/tipos/      esos ejemplos ya armados: video y portada
pruebas/           pruebas automáticas con herramientas falsas
colaboradores/
  santiago/        trabajo en bruto de Santiago
  jriesgo/         trabajo en bruto de jriesgo
    parametros/    parámetros de corrección: la app los carga sola
docs/BITACORA.md   registro del proceso
skills/            skills para Claude Code y Codex (ver skills/README.md)
scripts/           instalación, copia de skills, revisión de colaboración, render de las muestras, armado del ZIP
instalador/        el instalador de Windows que va en el ZIP: doble clic, requisitos con winget y desinstalador
```

## Pruebas sin gastar

```
npm run probar
```

Son 37 pruebas con un Claude, un Codex y un Higgsfield **falsos**, en una carpeta temporal: no usan tus cuentas ni tocan tus proyectos. Revisan, entre otras cosas, que Detener funcione, que dos clics no inicien dos producciones, que nada gaste créditos sin aprobación, que no se cobre dos veces, que las correcciones no se mezclen entre versiones, que la lista de pasos de Claude se vuelva el avance y que el acceso completo se confirme aparte sin aflojar los bloqueos. Córrelas antes de subir cambios a `server/`, `src/lib/` o `pruebas/`.

```
npm run laboratorio
```

Abre la app en <http://localhost:5190> con esos mismos programas falsos, para probar la interfaz sin gastar ni tocar tus sesiones. Su Claude falso hace una producción de demostración de medio minuto: va cumpliendo una lista de pasos y deja una muestra de estilo como si fuera el video, para que puedas ver la ventana de producción, revisar y mandar correcciones.

## Colaboración
- Cada quien trabaja en su carpeta dentro de `colaboradores/`.
- `npm run revisar` reporta qué subió cada persona, archivos idénticos y parámetros repetidos o mal formados.
- La integración y la resolución de duplicados se documentan en [`docs/BITACORA.md`](docs/BITACORA.md). El protocolo está en [`CLAUDE.md`](CLAUDE.md).

## Skills
`npm run skills` copia las skills instaladas en tu equipo a `skills/local/` (privado) y las de licencia abierta a `skills/vendor/` (público), sin borrar las que ya están ahí. Las de Hyperframes están incluidas. Detalle en [`skills/README.md`](skills/README.md).

## Estado
Versión 0.3.

- **Probado sin gastar ninguna cuenta:** el recorrido completo en Windows con Claude Code y Hyperframes reales (producir, exportar un MP4, responder y detener), con respuestas simuladas en lugar del modelo. También la aprobación de créditos, con un Higgsfield falso. Solo se hicieron consultas gratuitas al real.
- **Instaladores:** se probaron desde cero en Windows, simulando las instalaciones globales. El de macOS y Linux se probó con Git Bash en Windows, pero todavía no en una Mac ni en Linux.
- **Instalador con ZIP (Windows):** se probó en una carpeta temporal: instalar, actualizar conservando proyectos y `.env`, arrancar el servidor y desinstalar. La instalación de Node.js, Git y FFmpeg con permiso de administrador, los accesos y el registro en Aplicaciones no se ejecutaron de verdad en esa prueba (el registro sí, en una clave de prueba que se borró).
- **La ventana de producción, las correcciones desde la app y el acceso completo** se probaron con el Claude falso (pruebas automáticas y laboratorio), no con una producción real del modelo.
- **Todavía sin probar:** un video hecho por el modelo real, una generación pagada de Higgsfield y Codex. Sus comandos, incluidos los de acceso completo, se revisaron con el código oficial de la versión 0.172.0, pero no se han ejecutado.
