// Renderiza los videos de muestra de la app: los de cada estilo visual (paso «Estilo visual»)
// y los de cada tipo de video (paso «Tipo de video»).
//
//   npm run estilos               → todos los estilos de estilos/
//   npm run estilos -- neon retro → solo esos
//   npm run tipos                 → las muestras de tipos/ («npm run tipos -- ia 3d» para algunas)
//
// Cada muestra es una carpeta. Según lo que traiga:
//   index.html    → composición de Hyperframes: se renderiza en esta computadora (no usa ninguna cuenta ni la nube).
//   montaje.json  → cortes de videos que ya existen (muestras de estilo o un archivo de la carpeta), pegados con FFmpeg.
// El resultado va a public/<estilos|tipos>/<id>.mp4 (ligero, para la tarjeta) y <id>.jpg (la portada: se muestra
// mientras carga y cuando pausas las muestras). Los estilos llevan además <id>-cuadros.jpg para el agente.
// El cuadro de la portada se elige con <meta name="tamo:portada" content="segundos"> o con "portada" en montaje.json.
//
// Aquí no se genera nada con IA: las tomas generadas que usan algunas muestras ya están guardadas en su carpeta assets/.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argumentos = process.argv.slice(2);
const DE_TIPOS = argumentos.includes('--tipos');
const GRUPO = DE_TIPOS ? 'tipos' : 'estilos';
const FUENTES = path.join(RAIZ, GRUPO);
const SALIDA = path.join(RAIZ, 'public', GRUPO);
const HYPERFRAMES = path.join(RAIZ, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
const ENTORNO = { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1', HYPERFRAMES_NO_UPDATE_CHECK: '1', HYPERFRAMES_SKIP_SKILLS: '1' };
// Los tipos llevan video real (más detalle que una animación plana): se comprimen un poco más para que la tarjeta cargue rápido.
const CRF = DE_TIPOS ? '29' : '27';

const correr = (prog, args) => {
  const r = spawnSync(prog, args, { cwd: RAIZ, env: ENTORNO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${path.basename(prog)} falló:\n${(r.stderr || r.stdout || r.error?.message || '').slice(-3000)}`);
  return r.stdout;
};
const tiene = (id, archivo) => fs.existsSync(path.join(FUENTES, id, archivo));

/** Pega los cortes de un montaje en un solo video (1280×720, 30 fps). Devuelve la ruta del resultado. */
function montar(id, montaje, destino) {
  const cortes = Array.isArray(montaje.cortes) ? montaje.cortes : [];
  if (!cortes.length) throw new Error('El montaje no tiene cortes.');
  const entradas = [], filtros = [];
  cortes.forEach((c, i) => {
    const origen = c.estilo
      ? path.join(RAIZ, 'public', 'estilos', `${String(c.estilo).replace(/[^a-z0-9-]/g, '')}.mp4`)
      : path.join(FUENTES, id, path.basename(String(c.archivo || '')));
    if (!fs.existsSync(origen)) throw new Error(`No existe ${path.relative(RAIZ, origen)}${c.estilo ? ' (corre primero «npm run estilos»)' : ''}.`);
    if (c.desde != null) entradas.push('-ss', String(Number(c.desde) || 0));
    if (c.dura != null) entradas.push('-t', String(Number(c.dura) || 1));
    entradas.push('-i', origen);
    filtros.push(`[${i}:v]scale=1280:720:flags=lanczos,fps=30,setsar=1,format=yuv420p[v${i}]`);
  });
  filtros.push(`${cortes.map((_, i) => `[v${i}]`).join('')}concat=n=${cortes.length}:v=1:a=0[v]`);
  correr('ffmpeg', ['-y', '-v', 'error', ...entradas, '-filter_complex', filtros.join(';'), '-map', '[v]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-an', destino]);
  return destino;
}

if (!fs.existsSync(HYPERFRAMES)) { console.error('Falta Hyperframes: corre «npm install» primero.'); process.exit(1); }
const todos = fs.existsSync(FUENTES)
  ? fs.readdirSync(FUENTES, { withFileTypes: true }).filter((d) => d.isDirectory() && (tiene(d.name, 'index.html') || tiene(d.name, 'montaje.json'))).map((d) => d.name)
  : [];
const pedidos = argumentos.filter((a) => !a.startsWith('--'));
const ids = pedidos.length ? pedidos : todos;
const raros = ids.filter((id) => !todos.includes(id));
if (raros.length) { console.error(`No existen en ${GRUPO}/: ${raros.join(', ')}`); process.exit(1); }

fs.mkdirSync(SALIDA, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `tamo-${GRUPO}-`));
let fallas = 0;
try {
  for (const id of ids) {
    const dir = path.join(FUENTES, id);
    const crudo = path.join(tmp, `${id}.mp4`);
    let portada = 2;
    try {
      if (tiene(id, 'index.html')) {
        const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
        portada = Number(html.match(/<meta\s+name="tamo:portada"\s+content="([\d.]+)"/)?.[1] ?? 2);
        process.stdout.write(`· ${id}: renderizando… `);
        correr(process.execPath, [HYPERFRAMES, 'render', dir, '-o', crudo, '--fps', '30', '--quality', 'looks', '--quiet']);
      } else {
        const montaje = JSON.parse(fs.readFileSync(path.join(dir, 'montaje.json'), 'utf8'));
        portada = Number(montaje.portada ?? 1);
        process.stdout.write(`· ${id}: montando… `);
        montar(id, montaje, crudo);
      }
      // Tarjeta: 960×540, sin audio y con el índice al principio para que empiece a reproducirse de inmediato.
      correr('ffmpeg', ['-y', '-v', 'error', '-i', crudo, '-vf', 'scale=960:540:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF,
        '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', '-an', path.join(SALIDA, `${id}.mp4`)]);
      correr('ffmpeg', ['-y', '-v', 'error', '-ss', String(portada), '-i', crudo, '-frames:v', '1', '-vf', 'scale=960:540:flags=lanczos', '-q:v', '4', path.join(SALIDA, `${id}.jpg`)]);
      const kb = (f) => Math.round(fs.statSync(path.join(SALIDA, f)).size / 1024);
      if (DE_TIPOS) { console.log(`listo (${kb(`${id}.mp4`)} KB de video, ${kb(`${id}.jpg`)} KB de portada)`); continue; }
      // Hoja de 6 cuadros (0.7 s, 1.7 s… 4.7 s y 5.2 s, a 30 fps; lejos de los cortes en el beat y antes de que la escena se vacíe para repetir): la app la copia al proyecto para que el agente vea el estilo.
      correr('ffmpeg', ['-y', '-v', 'error', '-i', crudo, '-vf', "select='eq(n,21)+eq(n,51)+eq(n,81)+eq(n,111)+eq(n,141)+eq(n,157)',scale=640:360:flags=lanczos,tile=3x2:padding=8:color=0x1b1d1a", '-frames:v', '1', '-q:v', '5', path.join(SALIDA, `${id}-cuadros.jpg`)]);
      console.log(`listo (${kb(`${id}.mp4`)} KB de video, ${kb(`${id}.jpg`)} KB de portada, ${kb(`${id}-cuadros.jpg`)} KB de cuadros)`);
    } catch (e) { fallas++; console.log('falló'); console.error(e.message); }
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(fallas ? 1 : 0);
