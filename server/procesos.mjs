// Arrancar y detener programas SIN pasar por la terminal del sistema.
//
// Por qué:
//  1. Nada de lo que escriba el usuario o el agente (rutas, prompts…) puede colarse como un comando.
//  2. Sin una terminal en medio, "Detener" llega de verdad al programa y a todo lo que haya abierto.
//     (Antes se cerraba solo la terminal intermedia y el agente seguía gastando.)

import { spawn, spawnSync, execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const WIN = process.platform === 'win32';
const SYS32 = WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32') : '';
const esArchivo = (ruta) => { try { return fs.statSync(ruta).isFile(); } catch { return false; } };

/** En Windows, npm instala un .cmd que solo llama a otro archivo. Se busca ese archivo para ejecutarlo directo. */
function destinoDelCmd(cmd) {
  let texto;
  try { texto = fs.readFileSync(cmd, 'utf8'); } catch { return null; }
  for (const m of texto.matchAll(/"%(?:~dp0|dp0%)[\\/]*([^"%\r\n]+\.(?:js|mjs|cjs|exe))"/gi)) {
    if (/^node\.exe$/i.test(m[1])) continue;
    const real = path.join(path.dirname(cmd), m[1]);
    if (esArchivo(real)) return /\.exe$/i.test(real) ? { archivo: real, previos: [] } : { archivo: process.execPath, previos: [real] };
  }
  return null;
}

/** Busca un programa en el PATH. Devuelve cómo ejecutarlo, o null si no está instalado. */
export function resolver(nombre) {
  if (!/^[a-z0-9_-]+$/i.test(nombre)) return null;
  for (const trozo of (process.env.PATH || '').split(path.delimiter)) {
    const dir = trozo.trim().replace(/^"(.*)"$/, '$1');
    if (!path.isAbsolute(dir)) continue; // nunca desde la carpeta actual
    if (!WIN) {
      const ruta = path.join(dir, nombre);
      try { fs.accessSync(ruta, fs.constants.X_OK); if (esArchivo(ruta)) return { archivo: ruta, previos: [] }; } catch { /* sigue buscando */ }
      continue;
    }
    const exe = path.join(dir, `${nombre}.exe`);
    if (esArchivo(exe)) return { archivo: exe, previos: [] };
    const cmd = path.join(dir, `${nombre}.cmd`);
    if (esArchivo(cmd)) return destinoDelCmd(cmd) || { archivo: cmd, previos: [], porTerminal: true };
  }
  return null;
}

export function lanzar(prog, args, opciones = {}) {
  // En Mac y Linux cada programa va en su propio grupo, para poder detenerlo con todo lo que abra.
  const base = { windowsHide: true, detached: !WIN, ...opciones };
  if (!prog.porTerminal) return spawn(prog.archivo, [...prog.previos, ...args], base);
  // Último recurso: un .cmd que no se pudo leer. Solo se aceptan argumentos sin espacios ni símbolos.
  if (args.some((a) => !/^[\w@+=:,./\\-]+$/.test(a))) throw new Error(`No puedo ejecutar ${path.basename(prog.archivo)} de forma segura. Vuelve a instalarlo con npm.`);
  return spawn([`"${prog.archivo}"`, ...args].join(' '), { ...base, shell: true });
}

const terminado = (hijo) => hijo.exitCode !== null || hijo.signalCode !== null;
const senal = (hijo, s) => { try { process.kill(-hijo.pid, s); } catch { try { hijo.kill(s); } catch { /* ya no existe */ } } };

/** Termina un programa y todo lo que haya abierto. Devuelve true solo si se comprobó que terminó. */
export async function matarArbol(hijo, ms = 10000) {
  if (!hijo?.pid || terminado(hijo)) return true;
  const salida = new Promise((ok) => hijo.once('exit', () => ok(true)));
  if (WIN) {
    await new Promise((ok) => execFile(path.join(SYS32, 'taskkill.exe'), ['/PID', String(hijo.pid), '/T', '/F'], { windowsHide: true }, () => ok()));
  } else {
    senal(hijo, 'SIGTERM');
    const insiste = setTimeout(() => senal(hijo, 'SIGKILL'), 3000);
    salida.then(() => { clearTimeout(insiste); senal(hijo, 'SIGKILL'); }); // lo que quede de su grupo
  }
  let reloj;
  const limite = new Promise((ok) => { reloj = setTimeout(() => ok(terminado(hijo)), ms); });
  const listo = await Promise.race([salida, limite]);
  clearTimeout(reloj);
  return listo;
}

/** Versión inmediata, para cuando el propio servidor se está cerrando. */
export function matarYa(hijo) {
  if (!hijo?.pid || terminado(hijo)) return;
  if (WIN) spawnSync(path.join(SYS32, 'taskkill.exe'), ['/PID', String(hijo.pid), '/T', '/F'], { windowsHide: true });
  else senal(hijo, 'SIGKILL');
}

/** Corre un programa corto y devuelve lo que respondió. Nunca lanza errores. */
export function correr(nombre, args, { ms = 12000, cwd, env, maximo = 4e6 } = {}) {
  return new Promise((resolve) => {
    const prog = resolver(nombre);
    if (!prog) return resolve({ ok: false, existe: false, codigo: null, tardo: false, salida: '', error: '' });
    let hijo;
    try { hijo = lanzar(prog, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { return resolve({ ok: false, existe: true, codigo: null, tardo: false, salida: '', error: e.message }); }
    const partes = { salida: [], error: [] };
    let total = 0, listo = false, tardo = false;
    const junta = (cual) => (d) => { total += d.length; if (total <= maximo) partes[cual].push(d); };
    const texto = (cual) => Buffer.concat(partes[cual]).toString('utf8').trim();
    const fin = (codigo, extra = '') => {
      if (listo) return;
      listo = true; clearTimeout(reloj);
      resolve({ ok: codigo === 0 && !tardo, existe: true, codigo, tardo, salida: texto('salida'), error: [texto('error'), extra].filter(Boolean).join('\n') });
    };
    const reloj = setTimeout(() => { tardo = true; matarArbol(hijo).then(() => fin(null)); }, ms);
    hijo.stdout.on('data', junta('salida'));
    hijo.stderr.on('data', junta('error'));
    hijo.on('error', (e) => fin(null, e.message));
    hijo.on('close', (codigo) => fin(codigo));
  });
}
