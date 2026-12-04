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
  datos.pasos = (e.pasos || []).map(({ uso, ...paso }) => paso); // `uso` solo sirve mientras llega el número de la tarea
  try { await guardarJson(archivoDe(dir), { ...datos, lineas: e.lineas.slice(-300) }); } catch (err) { console.error('No se pudo guardar el avance:', err.message); }
}

export async function ultima(dir) {
  try {
    const e = JSON.parse(await fsp.readFile(archivoDe(dir), 'utf8'));
    if (VIVOS.has(e.estado)) e.estado = 'interrumpida'; // no está viva en este servidor: se cerró a la mitad
    return { ...e, sesion: UUID.test(e.sesion || '') ? e.sesion : null, lineas: Array.isArray(e.lineas) ? e.lineas : [], pasos: Array.isArray(e.pasos) ? e.pasos : [] };
  } catch { return null; }
}

const vista = (e, desde = 0) => ({
  clave: e.clave, id: e.id, nombre: e.nombre, archivo: e.archivo, modelo: e.modelo, esfuerzo: e.esfuerzo, turno: e.turno,
  acceso: e.acceso === 'completo' ? 'completo' : 'protegido', estimado: e.estimado || null,
  inicio: e.inicio, termino: e.termino || null, estado: e.estado, viva: VIVOS.has(e.estado), puedeResponder: Boolean(e.sesion && e.conversacion) && !VIVOS.has(e.estado),
  // En qué va: su lista de pasos y, mientras no la tenga, la fase que se deduce de lo que hace.
  pasos: (e.pasos || []).map(({ id, texto, activo, estado }) => ({ id, texto, activo, estado })),
  fase: e.estado === 'preparando' ? 'preparar' : e.fase || null, faseMax: e.faseMax || 0, escritos: e.escritos || 0, ahora: e.ahora || '',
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

/**
 * Lo mismo, pero en palabras: es lo que se ve junto a la barra de avance («Ahora · Renderizando el video»).
 * El detalle técnico (el comando o la ruta completa) se queda en la bitácora, para quien quiera verlo.
 */
export function resumirAccion(nombre, entrada = {}, dir = '') {
  const archivo = (r) => {
    if (!r) return 'un archivo';
    const rel = path.relative(dir, String(r));
    const dentro = rel && !rel.startsWith('..') && !path.isAbsolute(rel);
    const partes = (dentro ? rel : path.basename(String(r))).split(/[\\/]+/).filter(Boolean);
    return corto(partes.length > 2 ? `…/${partes.slice(-2).join('/')}` : partes.join('/'), 60);
  };
  switch (nombre) {
    case 'Read': return `Leyendo ${archivo(entrada.file_path)}`;
    case 'Write': return `Escribiendo ${archivo(entrada.file_path)}`;
    case 'Edit': case 'MultiEdit': case 'NotebookEdit': return `Editando ${archivo(entrada.file_path)}`;
    case 'Glob': case 'Grep': case 'LS': return 'Buscando en los archivos del proyecto';
    case 'Skill': return `Consultando la guía de ${corto(entrada.skill, 40)}`;
    case 'WebSearch': return 'Buscando en internet';
    case 'WebFetch': return 'Leyendo una página de internet';
    case 'Agent': case 'Task': return 'Trabajando con un ayudante';
    case 'Bash': case 'PowerShell': return resumirComando(entrada.command);
    default: return `Usando ${corto(nombre, 40)}`;
  }
}

const PROGRAMAS = [
  [['cat', 'type', 'head', 'tail', 'less', 'more', 'get-content', 'gc', 'sed', 'awk'], 'Leyendo archivos del proyecto'],
  [['ls', 'dir', 'tree', 'find', 'get-childitem', 'gci', 'stat', 'test-path', 'wc', 'du', 'pwd'], 'Revisando los archivos del proyecto'],
  [['grep', 'rg', 'findstr', 'select-string'], 'Buscando en los archivos del proyecto'],
  [['mkdir', 'md', 'new-item', 'touch'], 'Preparando carpetas'],
  [['cp', 'copy', 'copy-item', 'mv', 'move', 'move-item', 'xcopy', 'robocopy'], 'Acomodando archivos'],
  [['rm', 'del', 'remove-item', 'rmdir'], 'Quitando archivos que ya no usa'],
  [['node', 'python', 'python3', 'py'], 'Corriendo un script'],
  [['git'], 'Consultando el historial del proyecto'],
  [['curl', 'wget', 'invoke-webrequest', 'iwr'], 'Consultando internet'],
  [['echo', 'printf', 'write-output', 'write-host', 'sleep', 'start-sleep', 'timeout'], 'Anotando su avance'],
];

function resumirComando(comando) {
  // Un comando suele empezar con «cd carpeta &&»: lo que importa es el programa que corre después.
  const partes = String(comando || '').split(/&&|\|\||;|\n/).map((s) => s.trim()).filter(Boolean);
  const util = partes.find((s) => !/^(cd|pushd|popd|set-location|sl|export|set|\$env:)/i.test(s)) || partes[0] || '';
  const sub = /\bhyperframes(?:@\S+)?\s+([a-z][\w-]*)/i.exec(util)?.[1];
  if (sub === 'render') return 'Renderizando el video';
  if (sub === 'snapshot') return 'Sacando cuadros para revisarlos';
  if (sub === 'init') return 'Creando la composición';
  if (sub) return faseDe('Bash', { command: util }) === 'revisar' ? 'Revisando la composición' : 'Trabajando con Hyperframes';
  if (/\bffprobe\b/i.test(util)) return 'Midiendo un archivo de video o de audio';
  if (/\bffmpeg\b/i.test(util)) return /exports[\\/]/.test(util) ? 'Exportando el video' : 'Procesando video o audio';
  const m = /^(?:&\s*)?(?:"([^"]+)"|'([^']+)'|(\S+))/.exec(util) || []; // la ruta del programa puede llevar espacios
  const prog = (m[1] || m[2] || m[3] || '').replace(/\\/g, '/').split('/').pop().replace(/\.(exe|cmd|ps1|bat|mjs|js)$/i, '').toLowerCase();
  if (['npm', 'npx', 'pnpm', 'yarn'].includes(prog)) return /\s(install|i|add|ci)(\s|$)/.test(util) ? 'Instalando lo que le falta' : 'Usando una herramienta de Node';
  const conocido = PROGRAMAS.find(([nombres]) => nombres.includes(prog));
  return conocido ? conocido[1] : prog ? `Usando ${corto(prog, 30)}` : 'Ejecutando un comando';
}

/* ── en qué va ──
 * Claude lleva una lista de pasos (TodoWrite en unas versiones, TaskCreate/TaskUpdate en otras): es la barra de avance
 * de la app. Mientras no la tenga, la fase se deduce de lo que está haciendo. */
export const FASES = ['preparar', 'leer', 'proponer', 'construir', 'revisar', 'render', 'exportar'];
const ESCRIBE = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const LEE = new Set(['Read', 'Glob', 'Grep', 'LS', 'Skill', 'WebFetch', 'WebSearch']);
const TAREAS = new Set(['TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet']);
const ESTADOS_PASO = new Set(['pending', 'in_progress', 'completed']);
const MAX_PASOS = 30;

export function faseDe(nombre, entrada = {}) {
  if (ESCRIBE.has(nombre)) return /GENERACIONES\.json$/i.test(String(entrada.file_path || '')) ? 'proponer' : 'construir';
  if (LEE.has(nombre)) return 'leer';
  if (nombre !== 'Bash' && nombre !== 'PowerShell') return null;
  const cmd = String(entrada.command || ''), sub = /\bhyperframes(?:@\S+)?\s+([a-z][\w-]*)/i.exec(cmd)?.[1];
  if (sub === 'render') return 'render';
  if (['check', 'lint', 'snapshot', 'compare', 'diff', 'keyframes', 'timeline', 'measure', 'inspect'].includes(sub)) return 'revisar';
  if (sub) return 'construir';
  if (/\bffmpeg\b/.test(cmd)) return /exports[\\/]/.test(cmd) ? 'exportar' : 'construir';
  if (/\bffprobe\b/.test(cmd)) return 'leer';
  return null;
}

/** Anota un cambio en la lista de pasos. Devuelve true si la lista cambió. */
export function anotarPaso(e, nombre, entrada = {}, uso = null) {
  e.pasos ||= [];
  const texto = (t) => corto(t, 90);
  if (nombre === 'TodoWrite' && Array.isArray(entrada.todos)) {
    e.pasos = entrada.todos.slice(0, MAX_PASOS).map((t, i) => ({
      id: `t${i + 1}`, texto: texto(t?.content), activo: texto(t?.activeForm || t?.content), estado: ESTADOS_PASO.has(t?.status) ? t.status : 'pending',
    }));
    return true;
  }
  if (nombre === 'TaskCreate' && e.pasos.length < MAX_PASOS) {
    const t = entrada.subject || entrada.description;
    if (!t) return false;
    e.pasos.push({ id: null, uso, texto: texto(t), activo: texto(entrada.activeForm || entrada.active_form || t), estado: 'pending' });
    return true;
  }
  if (nombre === 'TaskUpdate') {
    const paso = e.pasos.find((x) => x.id != null && x.id === String(entrada.taskId ?? entrada.task_id ?? entrada.id ?? ''));
    if (!paso) return false;
    if (entrada.status === 'deleted') { e.pasos.splice(e.pasos.indexOf(paso), 1); return true; }
    if (ESTADOS_PASO.has(entrada.status)) paso.estado = entrada.status;
    if (entrada.subject) paso.texto = texto(entrada.subject);
    if (entrada.activeForm || entrada.active_form) paso.activo = texto(entrada.activeForm || entrada.active_form);
    return true;
  }
  return false;
}

/** TaskCreate no trae el número de la tarea: llega en su resultado («Task #3 created successfully: …»). */
function numeroDeTarea(e, bloque, estructurado) {
  const paso = (e.pasos || []).find((x) => x.uso && x.uso === bloque.tool_use_id);
  if (!paso) return;
  delete paso.uso;
  if (bloque.is_error) { e.pasos.splice(e.pasos.indexOf(paso), 1); return; }
  const texto = [].concat(bloque.content ?? '').map((c) => (typeof c === 'string' ? c : c?.text || '')).join(' ');
  let id = estructurado?.task?.id ?? /Task #(\S+?)[\s:]/.exec(`${texto} `)?.[1];
  // Si no lo dice, son consecutivos: el siguiente al mayor que ya se conoce.
  if (id == null) id = 1 + Math.max(0, ...e.pasos.map((x) => Number(x.id)).filter(Number.isFinite));
  paso.id = String(id);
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
      if (b.type !== 'tool_use') continue;
      if (TAREAS.has(b.name)) { anotarPaso(e, b.name, b.input, b.id); continue; } // se ve en la lista, no en la bitácora
      e.ahora = resumirAccion(b.name, b.input, e.dir); // junto a la barra, en palabras
      anotar(e, 'accion', describirAccion(b.name, b.input, e.dir)); // en la bitácora, el detalle
      const f = faseDe(b.name, b.input);
      if (f) { e.fase = f; e.faseMax = Math.max(e.faseMax || 0, FASES.indexOf(f)); }
      if (ESCRIBE.has(b.name)) e.escritos = (e.escritos || 0) + 1;
    }
  } else if (ev.type === 'user' && !ev.parent_tool_use_id) {
    const resultados = [].concat(ev.message?.content || []).filter((b) => b?.type === 'tool_result');
    for (const b of resultados) numeroDeTarea(e, b, resultados.length === 1 ? ev.tool_use_result : null);
  } else if (ev.type === 'system' && ev.subtype === 'task_list_statuses' && Array.isArray(ev.statuses)) {
    for (const s of ev.statuses) {
      const paso = (e.pasos || []).find((x) => x.id === String(s?.id));
      if (paso && ESTADOS_PASO.has(s.status)) paso.estado = s.status;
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

/** Minutos que se estimaron para este turno (los calcula la página). Solo se guardan si tienen sentido. */
const estimadoValido = (x) => {
  const min = Number(x?.min), max = Number(x?.max);
  return min > 0 && max >= min && max <= 600 ? { min: Math.round(min * 10) / 10, max: Math.round(max * 10) / 10 } : null;
};

/**
 * Arranca Claude en un lugar ya reservado. `mensaje` entra por stdin: nunca pasa por la línea de comandos.
 * `acceso`: 'protegido' (acceptEdits + la lista de permisos) o 'completo' (bypassPermissions; las reglas de bloqueo siguen aplicando).
 */
export async function arrancar(e, { archivo, modelo, esfuerzo, mensaje, previa = null, tuMensaje = '', acceso = 'protegido', estimado = null }) {
  const sesionPrevia = previa?.sesion || null;
  const prog = resolver('claude');
  if (!prog) throw new ErrorUsuario(412, 'No encontré Claude Code en esta computadora. Revisa la sección Cuentas.');
  if (sesionPrevia && !UUID.test(sesionPrevia)) throw new ErrorUsuario(400, 'La conversación guardada no es válida.');
  Object.assign(e, {
    archivo, modelo, esfuerzo, acceso: acceso === 'completo' ? 'completo' : 'protegido', estimado: estimadoValido(estimado),
    turno: (previa?.turno || 0) + 1, sesion: sesionPrevia || crypto.randomUUID(), conversacion: Boolean(previa), estado: 'trabajando',
    // Si continúa la misma conversación, su lista de pasos sigue siendo la misma.
    pasos: previa ? (previa.pasos || []).map((x) => ({ ...x })) : [], fase: null, faseMax: 0, escritos: 0, ahora: '',
  });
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
    '--permission-mode', e.acceso === 'completo' ? 'bypassPermissions' : 'acceptEdits', '--settings', '.tamo/permisos.json', '--strict-mcp-config',
    ...(sesionPrevia ? ['--resume', sesionPrevia] : ['--session-id', e.sesion]),
  ], {
    cwd: e.dir, stdio: ['pipe', 'pipe', 'pipe'],
    // Con los modelos nuevos, Claude Code solo lleva su lista de pasos si se le pide (comprobado en 2.1.335).
    env: { ...entornoParaClaude(), CLAUDE_CODE_ENABLE_TODO_TOOLS: '1' },
  });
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
