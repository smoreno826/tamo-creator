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

TAMO CREATOR hace tres cosas:

1. **Pregunta antes de producir.** Qué tipo de video, formato, estilo y audio, con ejemplos animados junto a cada opción.
2. **Te deja ver antes de gastar.** Un storyboard interactivo que dice claramente que no es el video final.
3. **Corrige señalando.** Te mueves por el video, encierras lo que no te gustó y escribes el cambio. El agente recibe el segundo exacto, la zona y una captura.

## Lo que te decimos y otros no
- **El audio generado por IA suena genérico y repetitivo.** Recomendamos tu carpeta de sonidos; tu agente te dice cómo editarlos.
- **El modelo más caro no garantiza un buen video.** Lo que más cambia el resultado es el esfuerzo con el que trabaja.
- **Cuánto de tu plan se va.** Un estimado con rango antes de lanzar, incluidas las rondas de corrección. Es una estimación nuestra, no un dato oficial, y se calibra con tu uso real. **Todavía no incluye todos los planes ni los límites semanales:** si tu plan no aparece o no tiene ventana de 5 horas, ese porcentaje no te sirve. Revisa tu uso real en Claude.
- **Cuántos créditos cuesta la IA generativa.** Es el precio que da Higgsfield, antes de generar. Tú eliges qué aprobar.
- **Qué puede hacer Claude en tu computadora.** Lo ves antes de empezar, incluidos los límites que no podemos garantizar.

## Instalación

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

Después inicia sesión **con tus cuentas** (una sola vez):

```
claude auth login       # hace falta aunque ya uses la app de Claude
codex                   # si usas Codex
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

Crea un acceso con el logotipo en el menú Inicio y en el escritorio. Después basta presionar la tecla Windows, escribir **TAMO CREATOR** y dar Enter: enciende el servidor si hace falta y abre la app en su propia ventana. Para quitarlo, el mismo comando con `-Quitar`.

| Pantalla | Qué haces |
| --- | --- |
| **Crear** | Respondes 7 pasos: tipo, formato, estilo, contenido, audio, cuenta/modelo/costo, resumen |
| **Preview** | Editas el storyboard y lo reproduces. Desde aquí produces, le respondes a Claude y apruebas la IA generativa |
| **Revisión** | Marcas correcciones sobre el video y ajustas parámetros. Cada versión tiene los suyos |
| **Conexiones** | Ves qué tienes instalado, si Claude y Higgsfield tienen sesión y cómo resolver lo que falta |

### Producir

| | Desde tu terminal | Desde la app (solo Claude) |
| --- | --- | --- |
| Cómo | Copias dos comandos. Son los mismos en Windows, macOS y Linux | Confirmas y presionas **Producir ahora** |
| Permisos | El agente te pregunta cuando necesita algo más | Solo lo que ves en la lista; lo demás se bloquea |
| Preguntas | Le respondes en la conversación | Le respondes en la app y sigue en la misma conversación |
| Detener | Desde la terminal | **Detener**, visible en todas las pantallas |

- **Detener** cierra Claude y lo que haya abierto, y solo te avisa que se detuvo cuando lo comprueba.
- **Si cierras la ventana, Claude sigue trabajando.** El navegador normalmente te pide confirmar antes de cerrarla. Al volver, ves su avance y el botón Detener. Si se cierra el servidor de la app, Claude también se detiene.
- **Solo hay una producción a la vez**, para no gastar doble.
- **Tus carpetas de sonidos y grabaciones son de solo lectura** para las herramientas de Claude. FFmpeg corre con los permisos de tu usuario y técnicamente podría guardar archivos en otra carpeta. En el modo «Dejárselo a Claude», Claude ejecuta código que él mismo escribe y podría saltarse estos límites.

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
src/               la app (datos, pantallas, miniaturas, estimador)
pruebas/           pruebas automáticas con herramientas falsas
colaboradores/
  santiago/        trabajo en bruto de Santiago
  jriesgo/         trabajo en bruto de jriesgo
    parametros/    parámetros de corrección: la app los carga sola
docs/BITACORA.md   registro del proceso
skills/            skills para Claude Code y Codex (ver skills/README.md)
scripts/           instalación, copia de skills, revisión de colaboración
```

## Pruebas sin gastar

```
npm run probar
```

Son 27 pruebas con un Claude y un Higgsfield **falsos**, en una carpeta temporal: no usan tus cuentas ni tocan tus proyectos. Revisan, entre otras cosas, que Detener funcione, que dos clics no inicien dos producciones, que nada gaste créditos sin aprobación, que no se cobre dos veces y que las correcciones no se mezclen entre versiones. Córrelas antes de subir cambios a `server/`, `src/lib/` o `pruebas/`.

## Colaboración
- Cada quien trabaja en su carpeta dentro de `colaboradores/`.
- `npm run revisar` reporta qué subió cada persona, archivos idénticos y parámetros repetidos o mal formados.
- La integración y la resolución de duplicados se documentan en [`docs/BITACORA.md`](docs/BITACORA.md). El protocolo está en [`CLAUDE.md`](CLAUDE.md).

## Skills
`npm run skills` copia las skills instaladas en tu equipo a `skills/local/` (privado) y las de licencia abierta a `skills/vendor/` (público), sin borrar las que ya están ahí. Las de Hyperframes están incluidas. Detalle en [`skills/README.md`](skills/README.md).

## Estado
Versión 0.2.

- **Probado sin gastar ninguna cuenta:** el recorrido completo en Windows con Claude Code y Hyperframes reales (producir, exportar un MP4, responder y detener), con respuestas simuladas en lugar del modelo. También la aprobación de créditos, con un Higgsfield falso. Solo se hicieron consultas gratuitas al real.
- **Instaladores:** se probaron desde cero en Windows, simulando las instalaciones globales. El de macOS y Linux se probó con Git Bash en Windows, pero todavía no en una Mac ni en Linux.
- **Todavía sin probar:** un video hecho por el modelo real, una generación pagada de Higgsfield y Codex. Sus comandos se revisaron con el código oficial de la versión 0.172.0.
