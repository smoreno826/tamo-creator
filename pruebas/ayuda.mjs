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

// Iniciar sesión como el programa real: muestra su mensaje y espera a que "apruebes en el navegador".
// Aquí aprobar es crear un archivo en el laboratorio (L.aprobar). Mientras espera, deja un latido para saber si sigue abierto.
const ENTRAR = `
async function entrar(nombre, mensaje, alAprobar) {
  console.log(mensaje);
  const aprobar = path.join(lab, 'aprobar-' + nombre), latido = path.join(lab, 'latido-sesion-' + nombre);
  for (;;) {
    fs.writeFileSync(latido, String(Date.now()));
    if (fs.existsSync(aprobar)) {
      const como = fs.readFileSync(aprobar, 'utf8'); fs.rmSync(aprobar, { force: true });
      if (como === 'rechazar') { console.error('Login failed: access denied'); process.exit(1); }
      alAprobar(); console.log('Login successful.'); process.exit(0);
    }
    await new Promise((ok) => setTimeout(ok, 100));
  }
}
`;

const CLAUDE = `
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const lab = process.env.TAMO_LAB, args = process.argv.slice(2), RAIZ_APP = ${JSON.stringify(RAIZ)};
let modo = {}; try { modo = JSON.parse(fs.readFileSync(path.join(lab, 'modo.json'), 'utf8')); } catch {}
${ENTRAR}
if (args[0] === '--version') { console.log('0.0.0 (falso)'); process.exit(); }
if (args[0] === 'auth') {
  const fuera = path.join(lab, 'fuera-claude');
  if (args[1] === 'login' || args[1] === 'logout') fs.appendFileSync(path.join(lab, 'cuentas.jsonl'), JSON.stringify({ programa: 'claude', args, heredadas: Object.keys(process.env).filter((k) => /^(CLAUDE|ANTHROPIC)/i.test(k)) }) + '\\n');
  if (args[1] === 'logout') { fs.writeFileSync(fuera, ''); console.log('Successfully logged out from your Anthropic account.'); process.exit(); }
  // El enlace que imprime el real es para pegar un código: la app no debe mostrarlo.
  if (args[1] === 'login') await entrar('claude', 'Opening browser to sign in...\\nIf the browser does not open, visit: https://claude.ai/oauth/authorize?code=true&client_id=falso', () => fs.rmSync(fuera, { force: true }));
  if (modo.authRara) { console.log('no es JSON'); process.exit(); }
  const dentro = !modo.sinSesion && !fs.existsSync(fuera);
  console.log(JSON.stringify({ loggedIn: dentro, authMethod: modo.metodo || 'claude.ai', email: 'privado@ejemplo.test' }));
  process.exit(dentro ? 0 : 1);
}
const partes = []; for await (const p of process.stdin) partes.push(p);
const prompt = Buffer.concat(partes).toString('utf8');
fs.appendFileSync(path.join(lab, 'claude.jsonl'), JSON.stringify({ args, prompt, cwd: process.cwd(), heredadas: Object.keys(process.env).filter((k) => /^(CLAUDE|ANTHROPIC)/i.test(k)) }) + '\\n');
const di = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const valor = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
di({ type: 'system', subtype: 'init', session_id: valor('--session-id') || valor('--resume'), model: 'modelo-falso', apiKeySource: 'none' });
di({ type: 'assistant', message: { content: [{ type: 'text', text: 'Revisé el brief: acción ✔' }, { type: 'tool_use', name: 'Bash', input: { command: 'ffmpeg -i a b' } }] } });
// Su lista de pasos, en los dos formatos que usa Claude Code según la versión.
let usos = 0;
const usa = (name, input) => { const id = 'toolu_falso_' + (++usos); di({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } }); return id; };
const devuelve = (id, content, extra = {}) => di({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content, ...extra }] } });
if (prompt.includes('PASOS-LISTA')) usa('TodoWrite', { todos: [
  { content: 'Leer el brief', activeForm: 'Leyendo el brief', status: 'completed' },
  { content: 'Construir las escenas', activeForm: 'Construyendo las escenas', status: 'in_progress' },
  { content: 'Renderizar', status: 'pending' },
] });
if (prompt.includes('PASOS-TAREAS')) {
  devuelve(usa('TaskCreate', { subject: 'Leer el brief', activeForm: 'Leyendo el brief' }), 'Task #1 created successfully: Leer el brief');
  devuelve(usa('TaskCreate', { subject: 'Construir las escenas' }), 'ok'); // sin número: es el consecutivo
  devuelve(usa('TaskCreate', { subject: 'No se pudo crear' }), 'falló', { is_error: true });
  devuelve(usa('TaskCreate', { subject: 'Renderizar' }), [{ type: 'text', text: 'Task #3 created successfully: Renderizar' }]);
  usa('TaskUpdate', { taskId: '1', status: 'completed' });
  usa('TaskUpdate', { taskId: '2', status: 'in_progress', activeForm: 'Construyendo' });
  usa('TaskUpdate', { taskId: '99', status: 'completed' }); // una tarea que no existe no cambia nada
  usa('Write', { file_path: 'composicion/index.html', content: '' });
  usa('Bash', { command: 'npx hyperframes render composicion -o exports/v01.mp4' });
}
// El storyboard con IA: escribe STORYBOARD.json (o uno roto, si el encargo lo pide) y termina. En el laboratorio, despacio.
if (prompt.includes('STORYBOARD.json')) {
  const pausa = (s) => new Promise((ok) => setTimeout(ok, modo.demo ? s * 1000 * (Number(modo.demo) || 1) : 0));
  const pasos = [['Leer el brief y la referencia', 'Leyendo el brief y la referencia', 'Read', { file_path: 'BRIEF.md' }],
    ['Repartir el tiempo en escenas', 'Repartiendo el tiempo en escenas', 'Read', { file_path: 'proyecto.json' }],
    ['Escribir el storyboard', 'Escribiendo el storyboard', 'Write', { file_path: 'STORYBOARD.json' }]];
  pasos.forEach(([subject, activeForm], i) => devuelve(usa('TaskCreate', { subject, activeForm }), 'Task #' + (i + 1) + ' created successfully: ' + subject));
  for (let i = 0; i < pasos.length; i++) {
    usa('TaskUpdate', { taskId: String(i + 1), status: 'in_progress' }); await pausa(1);
    usa(pasos[i][2], pasos[i][3]); await pausa(1.5);
    usa('TaskUpdate', { taskId: String(i + 1), status: 'completed' });
  }
  let dur = 15; try { dur = Number(JSON.parse(fs.readFileSync('proyecto.json', 'utf8')).duracion) || dur; } catch {}
  const a = Math.round(dur * 3) / 10, b = Math.round(dur * 4.5) / 10, c = Math.round((dur - a - b) * 10) / 10;
  const sb = { notas: 'Storyboard de prueba (Claude falso).', escenas: [
    { papel: 'Gancho', duracion: a, que_se_ve: 'Fondo carbón; entra el título en ámbar.', texto: 'Hola', segundos: [{ desde: 0, hasta: 0.8, que: 'el título sube desde abajo' }, { desde: 0.8, hasta: a, que: 'el título se queda; grano sutil' }] },
    { papel: 'Desarrollo', duracion: b, que_se_ve: 'Tres datos aparecen uno tras otro.', texto: '', segundos: [{ desde: 1, hasta: 2, que: 'segundo dato' }, { desde: 0, hasta: 1, que: 'primer dato' }] },
    { papel: 'Cierre', duracion: c, que_se_ve: 'Logotipo y llamada a la acción.', texto: 'Síguenos', segundos: [] },
  ] };
  // Como lo entregan a veces los modelos: dentro de una cerca de código.
  const F = String.fromCharCode(96).repeat(3), NL = String.fromCharCode(10);
  fs.writeFileSync('STORYBOARD.json', prompt.includes('STORYBOARD-ROTO') ? '{ "escenas": [ esto no es json' : F + 'json' + NL + JSON.stringify(sb, null, 2) + NL + F);
  di({ type: 'result', subtype: 'success', is_error: false, result: 'Listo: escribí STORYBOARD.json con ' + sb.escenas.length + ' escenas.', num_turns: 4, usage: {}, permission_denials: [] });
  process.exit();
}
// Para ver la interfaz (npm run laboratorio): una producción de mentira que tarda unos segundos, va cumpliendo
// su lista de pasos y deja en exports/ una muestra de estilo como si fuera el video. No usa ninguna cuenta.
if (modo.demo) {
  const pausa = (s) => new Promise((ok) => setTimeout(ok, s * 1000 * (Number(modo.demo) || 1)));
  if (args.includes('--resume')) { await pausa(4); di({ type: 'result', subtype: 'success', is_error: false, result: 'Continué con lo que me dijiste (demostración).', num_turns: 1, usage: {}, permission_denials: [] }); process.exit(); }
  const correccion = prompt.includes('Versión revisada:');
  const lista = correccion ? [
    ['Leer las correcciones y sus capturas', 'Leyendo las correcciones y sus capturas', 'Read', { file_path: 'correcciones/captura-01.png' }],
    ['Aplicar los cambios marcados', 'Aplicando los cambios marcados', 'Edit', { file_path: 'composicion/index.html' }],
    ['Revisar los cuadros corregidos', 'Revisando los cuadros corregidos', 'Bash', { command: 'npx hyperframes snapshot composicion --at 2' }],
    ['Renderizar la nueva versión', 'Renderizando la nueva versión', 'Bash', { command: 'npx hyperframes render composicion -o exports/nueva.mp4' }],
  ] : [
    ['Leer el brief y la skill de Hyperframes', 'Leyendo el brief y la skill de Hyperframes', 'Read', { file_path: 'BRIEF.md' }],
    ['Armar la composición y sus escenas', 'Armando la composición y sus escenas', 'Write', { file_path: 'composicion/index.html' }],
    ['Animar textos y transiciones', 'Animando textos y transiciones', 'Edit', { file_path: 'composicion/compositions/escena-01.html' }],
    ['Revisar cuadros clave', 'Revisando cuadros clave', 'Bash', { command: 'npx hyperframes check composicion --json' }],
    ['Renderizar y exportar el video', 'Renderizando y exportando el video', 'Bash', { command: 'npx hyperframes render composicion -o exports/nueva.mp4' }],
  ];
  lista.forEach(([subject, activeForm], i) => devuelve(usa('TaskCreate', { subject, activeForm }), 'Task #' + (i + 1) + ' created successfully: ' + subject));
  for (let i = 0; i < lista.length; i++) {
    usa('TaskUpdate', { taskId: String(i + 1), status: 'in_progress' });
    await pausa(1.2);
    usa(lista[i][2], lista[i][3]);
    await pausa(3);
    usa('TaskUpdate', { taskId: String(i + 1), status: 'completed' });
  }
  let estilo = 'cinetico'; try { estilo = JSON.parse(fs.readFileSync('proyecto.json', 'utf8')).estilo || estilo; } catch {}
  fs.mkdirSync('exports', { recursive: true });
  const nombre = 'v' + String(fs.readdirSync('exports').filter((a) => a.endsWith('.mp4')).length + 1).padStart(2, '0') + '.mp4';
  let hecho = false;
  // La copia conserva la fecha del original: se le pone la de ahora, como la tendría un render de verdad.
  for (const e of [estilo, 'cinetico']) {
    try {
      fs.copyFileSync(path.join(RAIZ_APP, 'public', 'estilos', e + '.mp4'), path.join('exports', nombre));
      fs.utimesSync(path.join('exports', nombre), new Date(), new Date());
      hecho = true; break;
    } catch {}
  }
  di({ type: 'result', subtype: 'success', is_error: false, num_turns: lista.length + 2, usage: {}, permission_denials: [],
    result: hecho ? 'Listo: exporté exports/' + nombre + '. (Demostración: es una muestra de estilo, no un video hecho con tu brief.)' : 'Terminé la demostración, pero no encontré una muestra de estilo para dejar como video.' });
  process.exit();
}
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
${ENTRAR}
const fuera = path.join(lab, 'fuera-higgsfield');
if (a[0] === 'auth' && a[1] === 'logout') { fs.writeFileSync(fuera, ''); console.log('Logged out.'); process.exit(); }
if (a[0] === 'auth' && a[1] === 'login') await entrar('higgsfield', modo.enlaceRaro
  ? 'Visit https://malo.test/robar or https://higgsfield.ai.malo.test/x\\nWaiting for approval...'
  : 'Open this URL in your browser:\\nhttps://clerk.higgsfield.ai/oauth/authorize?client_id=falso&redirect_uri=http://localhost:8765/callback\\nWaiting for approval...', () => fs.rmSync(fuera, { force: true }));
if (a[0] === 'account' && modo.sinRed) falla('dial tcp: lookup fnf-api-gw.higgsfield.ai: no such host');
if (a[0] === 'account' && fs.existsSync(fuera)) falla('Not authenticated.');
if (a[0] === 'account') di({ credits: modo.saldo ?? 100, email: 'privado@ejemplo.test', subscription_plan_type: 'plus' });
else if (a[0] === 'model' && a[1] === 'list') di([{ job_type: a[2] === '--image' ? 'foto_uno' : 'video_uno', display_name: 'Modelo', type: 'x' }, { job_type: '../malo', display_name: 'No debe pasar' }]);
else if (a[0] === 'model') console.log('PARAM prompt ' + a[2]);
else if (a[1] === 'cost') a[2] === 'modelo_malo' ? falla('Unknown params: inventado') : di({ credits: 12.5 });
else if (a[1] === 'create' && modo.estorbar) { fs.rmSync(modo.estorbar, { recursive: true, force: true }); fs.writeFileSync(modo.estorbar, 'estorbo'); di([crypto.randomUUID()]); }
else if (a[1] === 'create') modo.create === 'mudo' ? process.exit(0) : modo.create === 'error' ? falla('Not enough credits') : di([crypto.randomUUID()]);
else if (a[1] === 'wait' || a[1] === 'get') di({ id: a[2], status: modo.estado || 'completed', result_url: modo.estado ? null : 'https://ejemplo.test/' + a[2] + '.mp4', params: { id: crypto.randomUUID() } });
`;

// Sin sesión hasta que se inicia, como recién instalado.
const CODEX = `
import fs from 'node:fs'; import path from 'node:path';
const lab = process.env.TAMO_LAB, a = process.argv.slice(2);
fs.appendFileSync(path.join(lab, 'cuentas.jsonl'), JSON.stringify({ programa: 'codex', args: a }) + '\\n');
${ENTRAR}
const dentro = path.join(lab, 'dentro-codex');
if (a[0] === '--version') { console.log('codex-cli 0.0.0 (falso)'); process.exit(); }
if (a[0] === 'login' && a[1] === 'status') { console.error(fs.existsSync(dentro) ? 'Logged in using ChatGPT' : 'Not logged in'); process.exit(fs.existsSync(dentro) ? 0 : 1); }
if (a[0] === 'login') await entrar('codex', 'Starting local login server on http://localhost:1455.\\nIf your browser did not open, navigate to this URL to authenticate:\\n\\nhttps://auth.openai.com/oauth/authorize?response_type=code&client_id=falso', () => fs.writeFileSync(dentro, ''));
if (a[0] === 'logout') { const habia = fs.existsSync(dentro); fs.rmSync(dentro, { force: true }); console.log(habia ? 'Successfully logged out' : 'Not logged in'); process.exit(); }
console.error('codex falso: no sé hacer eso'); process.exit(2);
`;

export function crearLaboratorio() {
  const lab = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'tamo prueba ñ-'))); // con espacio y ñ a propósito
  const bin = path.join(lab, 'bin'), proyectos = path.join(lab, 'proyectos'), casa = path.join(lab, 'casa');
  for (const d of [bin, proyectos, path.join(casa, '.claude', 'skills', 'hyperframes')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(casa, '.claude', 'skills', 'hyperframes', 'SKILL.md'), '---\nname: hyperframes\n---\n');
  for (const [nombre, codigo] of Object.entries({ claude: CLAUDE, codex: CODEX, higgsfield: HIGGSFIELD, ffmpeg: 'process.exit(0)' })) {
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
    llamadas: {
      claude: () => leer('claude.jsonl'),
      higgsfield: (...inicio) => leer('higgsfield.jsonl').filter((a) => inicio.every((x, i) => a[i] === x)),
      cuentas: (programa, ...inicio) => leer('cuentas.jsonl').filter((c) => c.programa === programa && inicio.every((x, i) => c.args[i] === x)),
    },
    modo: (m) => fs.writeFileSync(path.join(lab, 'modo.json'), JSON.stringify(m)),
    /** Deja una sesión falsa iniciada o cerrada. */
    sesion(nombre, dentro) {
      const f = path.join(lab, nombre === 'codex' ? 'dentro-codex' : `fuera-${nombre}`);
      if (dentro === (nombre === 'codex')) fs.writeFileSync(f, ''); else fs.rmSync(f, { force: true });
    },
    /** Como si aprobaras (o rechazaras) en el navegador el inicio de sesión que está esperando. */
    aprobar: (nombre, como = 'aprobar') => fs.writeFileSync(path.join(lab, `aprobar-${nombre}`), como),
    /** ¿El programa que inicia sesión sigue abierto? */
    async esperandoSesion(nombre) {
      const ver = () => { try { return fs.readFileSync(path.join(lab, `latido-sesion-${nombre}`), 'utf8'); } catch { return ''; } };
      const antes = ver(); await espera(600); return antes !== ver();
    },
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
