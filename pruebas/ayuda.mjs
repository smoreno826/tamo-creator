// Laboratorio para probar la app SIN gastar nada: usa un "claude", un "higgsfield" y un "ffmpeg" de mentira.
// Todo ocurre en una carpeta temporal. Los programas reales quedan fuera del PATH y no se tocan tus proyectos.

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIN = process.platform === 'win32';
export const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function hasta(fn, ms = 15000) {
  for (const fin = Date.now() + ms; Date.now() < fin; await espera(100)) { const r = await fn(); if (r) return r; }
  throw new Error('Se acabó el tiempo de espera');
}

const CLAUDE = `
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const lab = process.env.TAMO_LAB, args = process.argv.slice(2);
let modo = {}; try { modo = JSON.parse(fs.readFileSync(path.join(lab, 'modo.json'), 'utf8')); } catch {}
if (args[0] === '--version') { console.log('0.0.0 (falso)'); process.exit(); }
if (args[0] === 'auth') {
  if (modo.authRara) { console.log('no es JSON'); process.exit(); }
  console.log(JSON.stringify({ loggedIn: !modo.sinSesion, authMethod: modo.metodo || 'claude.ai', email: 'privado@ejemplo.test' }));
  process.exit(modo.sinSesion ? 1 : 0);
}
const partes = []; for await (const p of process.stdin) partes.push(p);
const prompt = Buffer.concat(partes).toString('utf8');
fs.appendFileSync(path.join(lab, 'claude.jsonl'), JSON.stringify({ args, prompt, cwd: process.cwd(), heredadas: Object.keys(process.env).filter((k) => /^(CLAUDE|ANTHROPIC)/i.test(k)) }) + '\\n');
const di = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const valor = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
di({ type: 'system', subtype: 'init', session_id: valor('--session-id') || valor('--resume'), model: 'modelo-falso', apiKeySource: 'none' });
di({ type: 'assistant', message: { content: [{ type: 'text', text: 'Revisé el brief: acción ✔' }, { type: 'tool_use', name: 'Bash', input: { command: 'ffmpeg -i a b' } }] } });
if (prompt.includes('LENTO')) {
  // También abre otro programa: "Detener" debe terminar los dos.
  const late = (nombre) => 'const fs=require("fs");const f=' + JSON.stringify(path.join(lab, nombre)) + ';setInterval(()=>fs.writeFileSync(f,String(Date.now())),100);setTimeout(()=>process.exit(),25000)';
  spawn(process.execPath, ['-e', late('latido-hijo.txt')], { stdio: 'ignore' });
  setInterval(() => fs.writeFileSync(path.join(lab, 'latido.txt'), String(Date.now())), 100);
  await new Promise((ok) => setTimeout(ok, 25000));
  process.exit();
}
di({ type: 'result', subtype: 'success', is_error: false, result: 'Listo.', num_turns: 2, usage: {}, permission_denials: [{ tool_name: 'Bash', tool_input: { command: 'curl ejemplo' } }] });
`;

const HIGGSFIELD = `
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const lab = process.env.TAMO_LAB, a = process.argv.slice(2);
fs.appendFileSync(path.join(lab, 'higgsfield.jsonl'), JSON.stringify(a) + '\\n');
let modo = {}; try { modo = JSON.parse(fs.readFileSync(path.join(lab, 'modo.json'), 'utf8')); } catch {}
const di = (o) => console.log(JSON.stringify(o));
const falla = (t) => { console.error('Error: ' + t + '\\nHint: Run: hf ayuda'); process.exit(4); };
if (a[0] === 'account') di({ credits: modo.saldo ?? 100, email: 'privado@ejemplo.test', subscription_plan_type: 'plus' });
else if (a[0] === 'model' && a[1] === 'list') di([{ job_type: a[2] === '--image' ? 'foto_uno' : 'video_uno', display_name: 'Modelo', type: 'x' }, { job_type: '../malo', display_name: 'No debe pasar' }]);
else if (a[0] === 'model') console.log('PARAM prompt ' + a[2]);
else if (a[1] === 'cost') a[2] === 'modelo_malo' ? falla('Unknown params: inventado') : di({ credits: 12.5 });
else if (a[1] === 'create' && modo.estorbar) { fs.rmSync(modo.estorbar, { recursive: true, force: true }); fs.writeFileSync(modo.estorbar, 'estorbo'); di([crypto.randomUUID()]); }
else if (a[1] === 'create') modo.create === 'mudo' ? process.exit(0) : modo.create === 'error' ? falla('Not enough credits') : di([crypto.randomUUID()]);
else if (a[1] === 'wait' || a[1] === 'get') di({ id: a[2], status: modo.estado || 'completed', result_url: modo.estado ? null : 'https://ejemplo.test/' + a[2] + '.mp4', params: { id: crypto.randomUUID() } });
`;

export function crearLaboratorio() {
  const lab = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'tamo prueba ñ-'))); // con espacio y ñ a propósito
  const bin = path.join(lab, 'bin'), proyectos = path.join(lab, 'proyectos'), casa = path.join(lab, 'casa');
  for (const d of [bin, proyectos, path.join(casa, '.claude', 'skills', 'hyperframes')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(casa, '.claude', 'skills', 'hyperframes', 'SKILL.md'), '---\nname: hyperframes\n---\n');
  for (const [nombre, codigo] of Object.entries({ claude: CLAUDE, higgsfield: HIGGSFIELD, ffmpeg: 'process.exit(0)' })) {
    fs.writeFileSync(path.join(bin, `${nombre}.mjs`), codigo);
    if (WIN) fs.writeFileSync(path.join(bin, `${nombre}.cmd`), `@"${process.execPath}" "%~dp0\\${nombre}.mjs" %*\r\n`);
    else fs.writeFileSync(path.join(bin, nombre), `#!/bin/sh\nexec "${process.execPath}" "${path.join(bin, `${nombre}.mjs`)}" "$@"\n`, { mode: 0o755 });
  }
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(path|home|userprofile|claude_config_dir|codex_home)$|^(anthropic|claude|higgsfield)_/i.test(k)) delete env[k];
  Object.assign(env, { PATH: bin, HOME: casa, USERPROFILE: casa, TAMO_LAB: lab, TAMO_PROYECTOS: proyectos });
  // Como si la app se hubiera abierto desde otra sesión de Claude: nada de esto debe llegar a la producción.
  Object.assign(env, { CLAUDECODE: '1', CLAUDE_EFFORT: 'max', CLAUDE_CODE_SIMPLE: '1', ANTHROPIC_BASE_URL: 'http://127.0.0.1:9', ANTHROPIC_API_KEY: 'llave-de-otra-sesion' });

  const leer = (archivo) => { try { return fs.readFileSync(path.join(lab, archivo), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  return {
    lab, proyectos, env,
    llamadas: { claude: () => leer('claude.jsonl'), higgsfield: (...inicio) => leer('higgsfield.jsonl').filter((a) => inicio.every((x, i) => a[i] === x)) },
    modo: (m) => fs.writeFileSync(path.join(lab, 'modo.json'), JSON.stringify(m)),
    /** ¿Alguno de los dos programas sigue trabajando? */
    async late() {
      const ver = () => ['latido.txt', 'latido-hijo.txt'].map((f) => { try { return fs.readFileSync(path.join(lab, f), 'utf8'); } catch { return ''; } });
      const antes = ver(); await espera(700); const ahora = ver();
      return { agente: antes[0] !== ahora[0], hijo: antes[1] !== ahora[1] };
    },
    reiniciarLatidos: () => ['latido.txt', 'latido-hijo.txt'].forEach((f) => fs.rmSync(path.join(lab, f), { force: true })),
    borrar: () => fs.rmSync(lab, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }),
  };
}

const puertoLibre = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Enciende el servidor real con las herramientas falsas. Al cerrar su entrada, se apaga como si cerraras la app. */
export async function encender(L) {
  const puerto = await puertoLibre();
  const codigo = `process.argv.push('--prod'); await import(${JSON.stringify(pathToFileURL(path.join(RAIZ, 'server', 'index.mjs')).href)}); process.stdin.on('end', () => process.exit(0)).resume();`;
  const proc = spawn(process.execPath, ['--input-type=module', '-e', codigo], { env: { ...L.env, PUERTO: String(puerto) }, stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  let errores = ''; proc.stderr.on('data', (d) => { errores += d; });
  const base = `http://127.0.0.1:${puerto}`;
  const pedir = async (ruta, datos, cabeceras = {}) => {
    const r = await fetch(base + ruta, datos === undefined ? { headers: cabeceras } : { method: 'POST', headers: { 'Content-Type': 'application/json', ...cabeceras }, body: JSON.stringify(datos) });
    return { codigo: r.status, datos: await r.json().catch(() => null) };
  };
  await hasta(async () => { if (proc.exitCode !== null) throw new Error(errores); try { return (await fetch(`${base}/api/proyectos`)).ok; } catch { return false; } });
  return {
    base, puerto, pedir, errores: () => errores,
    apagar: async () => { if (proc.exitCode === null) { const fin = new Promise((ok) => proc.once('exit', ok)); proc.stdin.end(); await fin; } },
  };
}

export const PROYECTO = { nombre: 'Prueba ñ', tipo: 'motion', formato: '16:9', duracion: 10, fps: 30, estilo: 'cinetico', audio: 'sin', plataforma: 'claude', motor: 'hyperframes', modelo: 'claude-sonnet-5-5', esfuerzo: 'high', plan: 'pro', rondas: 1, escenas: [], revisiones: {} };
