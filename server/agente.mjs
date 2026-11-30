// Pone a trabajar a Claude Code con la sesión del usuario, guarda su avance y lo detiene de verdad.
//
// Reglas:
//  · Solo hay UNA producción a la vez. El lugar se libera cuando se comprueba que el programa terminó, no antes.
//  · La producción no depende de la ventana: si la cierras, sigue; al volver ves el avance y el botón Detener.
//  · Si se cierra el servidor, la producción también se detiene: nunca queda un agente gastando sin control.

import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { correr, resolver, lanzar, matarArbol, matarYa } from './procesos.mjs';
import { guardarJson } from './archivos.mjs';

const MAX_LINEAS = 1500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIVOS = new Set(['preparando', 'trabajando', 'deteniendo']);
const archivoDe = (dir) => path.join(dir, '.tamo', 'ejecucion.json');

let actual = null; // la única producción viva

export class ErrorUsuario extends Error { constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; } }

/**
 * Entorno para Claude. Si la app se abrió desde otra sesión de Claude, se quitan las variables de esa sesión:
 * podrían cambiarle la cuenta, el esfuerzo o la conexión sin que el usuario lo sepa.
 */
export function entornoParaClaude(base = process.env) {
  const env = { ...base };
  if (Object.keys(env).some((k) => /^CLAUDECODE$/i.test(k))) {
    for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/i.test(k) && !/^(CLAUDE_CONFIG_DIR|CLAUDE_CODE_GIT_BASH_PATH)$/i.test(k)) delete env[k];
  }
  env.ENABLE_CLAUDEAI_MCP_SERVERS = 'false'; // sin conectores: gasta menos y cierra otra puerta a tus créditos
  return env;
}

/** Consulta gratuita: ¿Claude Code tiene sesión? `sesion: null` = no se pudo comprobar. No lee datos personales. */
export async function sesionClaude() {
  const r = await correr('claude', ['auth', 'status', '--json'], { ms: 20000, env: entornoParaClaude() });
  if (!r.existe) return { instalado: false, sesion: false, metodo: null };
  try {
    const d = JSON.parse(r.salida); // sin sesión responde con código 1, pero también en JSON
    return { instalado: true, sesion: typeof d.loggedIn === 'boolean' ? d.loggedIn : null, metodo: typeof d.authMethod === 'string' ? d.authMethod : null };
  } catch { return { instalado: true, sesion: null, metodo: null }; }
}

/* ── guardar y leer ── */
const colas = new WeakMap();
/** Los guardados van en fila: nunca se pisan y el último siempre tiene lo más reciente. */
function guardar(e) {
  const turno = (colas.get(e) || Promise.resolve()).then(() => escribir(e));
  colas.set(e, turno);
  return turno;
}
async function escribir(e) {
  const { hijo, fin, dir, pideDetener, colaError, reloj, ...datos } = e;
  try { await guardarJson(archivoDe(dir), { ...datos, lineas: e.lineas.slice(-300) }); } catch (err) { console.error('No se pudo guardar el avance:', err.message); }
}

export async function ultima(dir) {
  try {
    const e = JSON.parse(await fsp.readFile(archivoDe(dir), 'utf8'));
    if (VIVOS.has(e.estado)) e.estado = 'interrumpida'; // no está viva en este servidor: se cerró a la mitad
    return { ...e, sesion: UUID.test(e.sesion || '') ? e.sesion : null, lineas: Array.isArray(e.lineas) ? e.lineas : [] };
  } catch { return null; }
}

const vista = (e, desde = 0) => ({
  clave: e.clave, id: e.id, nombre: e.nombre, archivo: e.archivo, modelo: e.modelo, esfuerzo: e.esfuerzo, turno: e.turno,
  inicio: e.inicio, termino: e.termino || null, estado: e.estado, viva: VIVOS.has(e.estado), puedeResponder: Boolean(e.sesion && e.conversacion) && !VIVOS.has(e.estado),
  resultado: e.resultado || '', bloqueados: e.bloqueados || [], lineas: e.lineas.filter((l) => l.n > desde), siguiente: e.n,
});

/** La producción viva (de cualquier proyecto), sin la bitácora. */
export const enCurso = () => (actual ? { ...vista(actual, Infinity), lineas: [] } : null);

/** La producción viva o la última de un proyecto. */
export async function consultar(dir, id, desde = 0) {
  if (actual?.id === id) return vista(actual, desde);
  const e = await ultima(dir);
  return e ? vista(e, desde) : null;
}

/* ── traducir lo que reporta Claude a algo que se entienda ── */
function anotar(e, tipo, texto) {
  const t = String(texto ?? '').trim();
  if (!t) return;
  e.lineas.push({ n: ++e.n, t: Date.now(), tipo, texto: t.slice(0, 4000) });
  if (e.lineas.length > MAX_LINEAS) e.lineas.splice(0, e.lineas.length - MAX_LINEAS);
  // Mientras trabaja, el avance se guarda cada pocos segundos por si la app se cierra.
  if (e.hijo && !e.termino) e.reloj ||= setTimeout(() => { e.reloj = null; guardar(e); }, 5000).unref();
}
const corto = (t, n = 160) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };

export function describirAccion(nombre, entrada = {}, dir = '') {
  const ruta = (r) => { const rel = r ? path.relative(dir, r) : ''; return corto(rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : r); };
  switch (nombre) {
    case 'Bash': case 'PowerShell': return `Ejecuta: ${corto(entrada.command)}`;
    case 'Read': return `Lee: ${ruta(entrada.file_path)}`;
    case 'Write': return `Escribe: ${ruta(entrada.file_path)}`;
    case 'Edit': case 'MultiEdit': return `Edita: ${ruta(entrada.file_path)}`;
    case 'Glob': case 'Grep': return `Busca: ${corto(entrada.pattern)}`;
    case 'Skill': return `Usa la skill: ${corto(entrada.skill)}`;
    default: return `Usa: ${corto(nombre, 60)}`;
  }
}

function interpretar(e, ev) {
  if (ev.type === 'system' && ev.subtype === 'init') {
    if (UUID.test(ev.session_id || '')) e.sesion = ev.session_id;
    e.conversacion = true; // a partir de aquí se le puede responder, aunque la app se cierre
    guardar(e);
    anotar(e, 'info', `Claude empezó a trabajar con ${corto(ev.model, 60)}.`);
    if (ev.apiKeySource && !['none', 'oauth'].includes(ev.apiKeySource)) anotar(e, 'aviso', 'Ojo: Claude está usando una llave de API. Se cobra aparte de tu plan.');
  } else if (ev.type === 'assistant' && !ev.parent_tool_use_id) {
    for (const b of ev.message?.content || []) {
      if (b.type === 'text') anotar(e, 'texto', b.text);
      if (b.type === 'tool_use') anotar(e, 'accion', describirAccion(b.name, b.input, e.dir));
    }
  } else if (ev.type === 'result') {
    e.resultado = typeof ev.result === 'string' ? ev.result : '';
    e.bien = !ev.is_error;
    // Gasto real que reporta Claude, para calibrar el estimado. El costo equivale a precio de API: con suscripción no es un cobro.
    e.uso = { turnos: ev.num_turns, duracionMs: ev.duration_ms, tokens: ev.usage, porModelo: ev.modelUsage, costoEquivalenteApi: ev.total_cost_usd };
    e.bloqueados = [...new Set((ev.permission_denials || []).map((d) => describirAccion(d.tool_name, d.tool_input, e.dir)))].slice(0, 20);
    if (!e.bien && !e.resultado) e.resultado = `Claude se detuvo con un error (${corto(ev.subtype || 'sin detalle', 60)}).`;
  }
}

/* ── iniciar ── */
/** Reserva el lugar de inmediato (sin esperas de por medio) para que dos clics no lancen dos agentes. */
export function reservar({ dir, id, nombre }) {
  if (actual) throw new ErrorUsuario(409, `Ya hay una producción en curso${actual.nombre ? ` («${actual.nombre}»)` : ''}. Espera a que termine o detenla.`);
  actual = { clave: crypto.randomUUID(), dir, id, nombre, estado: 'preparando', inicio: Date.now(), n: 0, lineas: [], colaError: '', pideDetener: false };
  return actual;
}
export function soltar(e) { if (actual === e && !e.hijo) actual = null; }

/** Arranca Claude en un lugar ya reservado. `mensaje` entra por stdin: nunca pasa por la línea de comandos. */
export async function arrancar(e, { archivo, modelo, esfuerzo, mensaje, previa = null, tuMensaje = '' }) {
  const sesionPrevia = previa?.sesion || null;
  const prog = resolver('claude');
  if (!prog) throw new ErrorUsuario(412, 'No encontré Claude Code en esta computadora. Revisa la sección Conexiones.');
  if (sesionPrevia && !UUID.test(sesionPrevia)) throw new ErrorUsuario(400, 'La conversación guardada no es válida.');
  Object.assign(e, { archivo, modelo, esfuerzo, turno: (previa?.turno || 0) + 1, sesion: sesionPrevia || crypto.randomUUID(), conversacion: Boolean(previa), estado: 'trabajando' });
  if (previa) { e.lineas = previa.lineas; e.n = previa.lineas.at(-1)?.n || 0; } // la bitácora continúa
  if (tuMensaje) anotar(e, 'usuario', tuMensaje);
  await guardar(e);
  try {
    if (e.pideDetener) throw new ErrorUsuario(409, 'Se detuvo antes de empezar. No se gastó nada.');
    abrir(e, prog, { modelo, esfuerzo, mensaje, sesionPrevia });
  } catch (err) {
    Object.assign(e, { estado: e.pideDetener ? 'detenida' : 'fallo', termino: Date.now(), resultado: err.message });
    await guardar(e);
    throw err;
  }
  return vista(e);
}

function abrir(e, prog, { modelo, esfuerzo, mensaje, sesionPrevia }) {
  const hijo = lanzar(prog, [
    '-p', '--output-format', 'stream-json', '--verbose', '--model', modelo, '--effort', esfuerzo,
    '--permission-mode', 'acceptEdits', '--settings', '.tamo/permisos.json', '--strict-mcp-config',
    ...(sesionPrevia ? ['--resume', sesionPrevia] : ['--session-id', e.sesion]),
  ], { cwd: e.dir, env: entornoParaClaude(), stdio: ['pipe', 'pipe', 'pipe'] });
  e.hijo = hijo;

  let cerrado;
  e.fin = new Promise((ok) => { cerrado = ok; });
  let resto = '', hecho = false;
  const linea = (l) => { if (!l.trim()) return; try { interpretar(e, JSON.parse(l)); } catch { anotar(e, 'detalle', corto(l, 300)); } };
  const terminar = async (codigo, error) => {
    if (hecho) return;
    hecho = true;
    linea(resto); resto = '';
    e.termino = Date.now();
    clearTimeout(e.reloj); e.reloj = null;
    if (e.pideDetener) { e.estado = 'detenida'; anotar(e, 'aviso', 'Detenida. Claude ya no está trabajando.'); }
    else if (e.bien) e.estado = 'terminada';
    else {
      e.estado = 'fallo';
      e.resultado ||= error || corto(e.colaError, 600) || `Claude se cerró sin terminar (código ${codigo}).`;
    }
    await guardar(e);
    if (actual === e) actual = null; // hasta aquí se libera el lugar
    cerrado();
  };
  hijo.on('error', (err) => terminar(null, `No se pudo abrir Claude Code: ${err.message}`));
  hijo.on('close', (codigo) => terminar(codigo));
  hijo.on('exit', (codigo) => setTimeout(() => terminar(codigo), 3000)); // por si algo que abrió deja la salida abierta
  hijo.stdin.on('error', () => { /* se cerró antes de leer: lo reporta "close" */ });
  hijo.stdout.setEncoding('utf8'); hijo.stderr.setEncoding('utf8');
  hijo.stdout.on('data', (d) => { const partes = (resto + d).split('\n'); resto = partes.pop(); partes.forEach(linea); });
  hijo.stderr.on('data', (d) => { e.colaError = (e.colaError + d).slice(-2000); });
  hijo.stdin.end(mensaje, 'utf8');
}

/* ── detener ── */
export async function detener() {
  const e = actual;
  if (!e) return { habia: false, detenido: true };
  e.pideDetener = true;
  if (!e.hijo) return { habia: true, detenido: true }; // aún no arrancaba: arrancar() lo cancela
  e.estado = 'deteniendo';
  anotar(e, 'aviso', 'Deteniendo a Claude…');
  const murio = await matarArbol(e.hijo);
  if (murio) await Promise.race([e.fin, new Promise((ok) => setTimeout(ok, 5000))]);
  return { habia: true, detenido: murio, pid: murio ? undefined : e.hijo.pid };
}

/** El servidor se está cerrando: no se deja ningún agente trabajando solo. */
export function cerrarTodo() { if (actual?.hijo) matarYa(actual.hijo); }
