// IA generativa con aprobación del usuario.
//
// El agente NO puede gastar créditos (trabaja sin la sesión de Higgsfield). El recorrido es:
//   1. El agente escribe GENERACIONES.json con lo que propone y termina su turno.
//   2. El usuario pide el costo: la app se lo pregunta a Higgsfield (`generate cost`, que no genera nada).
//   3. El usuario elige y aprueba viendo el total y su saldo.
//   4. La app manda a generar EXACTAMENTE lo cotizado, una sola vez cada cosa, y descarga los resultados.
//
// Para no cobrar dos veces: cada cotización sirve una vez, el número de trabajo se guarda en cuanto Higgsfield lo da
// y nunca se reintenta un envío. Esperar y descargar sí se puede repetir: no cuesta.

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { correr } from './procesos.mjs';
import { guardarJson, conReintentos } from './archivos.mjs';
import { dentroDe } from './permisos.mjs';
import { ErrorUsuario } from './agente.mjs';

const MAXIMO = 20;
const VIGENCIA = 20 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const MEDIOS = new Set(['image', 'video', 'audio', 'image-references', 'video-references', 'audio-references', 'start-image', 'end-image']);
const RESERVADOS = new Set(['wait', 'wait-timeout', 'wait-interval', 'json', 'no-color', 'help', 'version', 'workspace', 'workspace-id']);
const EXTENSION = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'model/gltf-binary': 'glb' };

const propuestaDe = (dir) => path.join(dir, 'GENERACIONES.json');
const estadoDe = (dir) => path.join(dir, '.tamo', 'generaciones.json');
const cotizaciones = new Map(); // id → { proyecto, creada, huella, items }
const trabajando = new Map(); // proyecto → su estado más reciente, mientras hay generaciones en curso
const siguienteIntento = new Map();
const ocupados = new Set(); // proyectos cuyo estado se está reparando después de un cierre

const sinPistas = (t) => String(t || '').split(/\r?\n/).filter((l) => l.trim() && !/^\s*Hint:/i.test(l)).join(' ').replace(/^Error:\s*/i, '').slice(0, 300);
async function enTandas(lista, cuantas, fn) {
  const cola = [...lista];
  let fallo = null; // si una falla, las demás terminan antes de avisar
  await Promise.all(Array.from({ length: Math.min(cuantas, cola.length) }, async () => {
    while (cola.length) { try { await fn(cola.shift()); } catch (e) { fallo ||= e; } }
  }));
  if (fallo) throw fallo;
}

/** Números de trabajo que devuelve `generate create --json`, sin confundirlos con otros identificadores. */
export function trabajosDe(salida) {
  let d;
  try { d = JSON.parse(salida); } catch { return [...new Set(String(salida).match(UUIDS) || [])]; }
  const ids = [];
  const junta = (x) => {
    if (typeof x === 'string') { if (UUID.test(x)) ids.push(x); }
    else if (Array.isArray(x)) x.forEach(junta);
    else if (x && typeof x === 'object') {
      const lista = ['jobs', 'job_ids', 'ids'].find((k) => Array.isArray(x[k]) && x[k].length);
      junta(lista ? x[lista] : x.job_id ?? x.id);
    }
  };
  junta(d);
  return [...new Set(ids)];
}

/* ── leer y revisar la propuesta del agente ── */
function revisarItem(g, dir, carpetas, vistos) {
  const falla = (error) => ({ id: typeof g?.id === 'string' ? g.id.slice(0, 41) : '?', descripcion: String(g?.descripcion || '').slice(0, 300), modelo: String(g?.modelo || '').slice(0, 60), error });
  if (!g || typeof g !== 'object') return falla('No tiene el formato correcto.');
  if (typeof g.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(g.id)) return falla('El id solo puede llevar minúsculas, números y guiones.');
  if (vistos.has(g.id)) return falla('El id está repetido.');
  vistos.add(g.id);
  if (typeof g.modelo !== 'string' || !/^[a-z0-9][a-z0-9_]{1,60}$/.test(g.modelo) || g.modelo === 'workflow') return falla('El modelo no es válido.');
  if (!g.parametros || typeof g.parametros !== 'object' || Array.isArray(g.parametros)) return falla('Faltan los parámetros.');

  const args = [g.modelo], archivos = [], mostrar = {};
  for (const [clave, valor] of Object.entries(g.parametros)) {
    const normal = clave.replace(/_/g, '-');
    if (!/^[a-z][a-z0-9_-]{0,40}$/.test(clave) || RESERVADOS.has(normal)) return falla(`El parámetro «${clave.slice(0, 40)}» no está permitido.`);
    const valores = Array.isArray(valor) ? valor : [valor];
    if (!valores.length || valores.length > 12) return falla(`«${clave}» debe tener entre 1 y 12 valores.`);
    for (const v of valores) {
      if (!['string', 'number', 'boolean'].includes(typeof v) || (typeof v === 'number' && !Number.isFinite(v)) || String(v).length > 6000 || String(v).includes('\0')) return falla(`«${clave}» tiene un valor que no se puede usar.`);
      let final = String(v);
      const comoArchivo = final.length < 400 && !final.includes('\n') ? path.resolve(dir, final) : null;
      if (MEDIOS.has(normal)) {
        if (!UUID.test(final)) {
          let real;
          try { real = fs.realpathSync.native(comoArchivo); if (!fs.statSync(real).isFile()) throw new Error('no es archivo'); } catch { return falla(`No encontré el archivo de «${clave}»: ${final.slice(0, 120)}`); }
          const permitidas = [dir, ...carpetas].map((c) => { try { return fs.realpathSync.native(c); } catch { return null; } }).filter(Boolean);
          if (!permitidas.some((c) => dentroDe(c, real))) return falla(`El archivo de «${clave}» está fuera del proyecto y de tu carpeta de grabaciones.`);
          const m = fs.statSync(real);
          archivos.push({ nombre: path.relative(dir, real).startsWith('..') ? real : path.relative(dir, real), marca: `${real}|${m.size}|${m.mtimeMs}` });
          final = real;
        }
      } else if (comoArchivo && final.trim() && fs.existsSync(comoArchivo)) return falla(`«${clave}» parece un archivo, y ese parámetro no acepta archivos.`);
      args.push(`--${MEDIOS.has(normal) ? normal : clave}=${final}`); // con "=" un valor nunca se confunde con otra opción
    }
    mostrar[clave] = Array.isArray(valor) ? valor.map(String) : String(valor);
  }
  return { id: g.id, descripcion: String(g.descripcion || '').slice(0, 300), escena: Number.isInteger(g.escena) ? g.escena : null, modelo: g.modelo, parametros: mostrar, archivos, args };
}

export async function leerPropuesta(dir, carpetas = []) {
  let texto;
  try { texto = await fsp.readFile(propuestaDe(dir), 'utf8'); } catch { return null; }
  let datos;
  try { datos = JSON.parse(texto.replace(/^﻿/, '')); } catch { return { items: [], error: 'GENERACIONES.json no se pudo leer: no es un JSON válido.', huella: '' }; }
  const lista = datos?.generaciones;
  if (!Array.isArray(lista) || !lista.length) return { items: [], error: 'GENERACIONES.json no tiene ninguna generación.', huella: '' };
  if (lista.length > MAXIMO) return { items: [], error: `Son demasiadas generaciones juntas (${lista.length}). El máximo por ronda es ${MAXIMO}.`, huella: '' };
  const vistos = new Set();
  const items = lista.map((g) => revisarItem(g, dir, carpetas, vistos));
  // La huella cambia si cambia cualquier cosa que se vaya a mandar, incluidos los archivos.
  const huella = crypto.createHash('sha256').update(JSON.stringify(items.map((i) => [i.id, i.args || i.error, i.archivos]))).digest('hex');
  return { items, error: null, huella };
}

/* ── estado guardado ── */
/** Todo lo que se ha aprobado en el proyecto, de cualquier ronda: lo pagado nunca se deja de esperar. */
const todas = (estado) => estado.rondas.flatMap((r) => r.items);
async function leerEstado(dir) {
  try { const e = JSON.parse(await fsp.readFile(estadoDe(dir), 'utf8')); return Array.isArray(e.rondas) ? e : { rondas: [] }; } catch { return { rondas: [] }; }
}
const guardarEstado = (dir, estado) => guardarJson(estadoDe(dir), estado); // si falla antes de enviar, no se manda nada

/* ── cuenta ── */
export async function cuenta() {
  const r = await correr('higgsfield', ['account', 'status', '--json'], { ms: 20000 });
  if (!r.existe) return { instalado: false, sesion: false };
  // Sin sesión, Higgsfield lo dice. Cualquier otra falla (sin internet, por ejemplo) no permite saberlo.
  if (!r.ok) return { instalado: true, sesion: /not authenticated|not logged in|auth login/i.test(`${r.salida}\n${r.error}`) ? false : null };
  // Solo se usan el plan y los créditos: nunca el correo.
  try { const d = JSON.parse(r.salida); return { instalado: true, sesion: true, creditos: Number.isFinite(d.credits) ? d.credits : null, plan: typeof d.subscription_plan_type === 'string' ? d.subscription_plan_type : null }; }
  catch { return { instalado: true, sesion: true, creditos: null, plan: null }; }
}

/* ── cotizar: no genera nada ── */
export async function cotizar({ dir, id, carpetas }) {
  if (trabajando.has(id)) throw new ErrorUsuario(409, 'Espera a que terminen las generaciones en curso.');
  const p = await leerPropuesta(dir, carpetas);
  if (!p) throw new ErrorUsuario(404, 'No hay ninguna propuesta de generaciones.');
  if (p.error) throw new ErrorUsuario(422, p.error);
  const c = await cuenta();
  if (!c.instalado) throw new ErrorUsuario(412, 'No encontré la herramienta de Higgsfield. Revisa la sección Cuentas.');
  if (c.sesion === false) throw new ErrorUsuario(412, 'Higgsfield no tiene una sesión iniciada. Inicia sesión en la sección Cuentas.');
  if (!c.sesion) throw new ErrorUsuario(412, 'No pude comprobar tu cuenta de Higgsfield. Revisa tu conexión a internet y vuelve a intentarlo.');
  const items = p.items.map((i) => ({ ...i, creditos: null }));
  await enTandas(items.filter((i) => !i.error), 3, async (i) => {
    const r = await correr('higgsfield', ['generate', 'cost', ...i.args, '--json'], { ms: 10 * 60000, cwd: dir });
    let n = null;
    if (r.ok) { try { n = JSON.parse(r.salida).credits; } catch { /* respuesta inesperada */ } }
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0) i.creditos = n;
    else i.error = r.tardo ? 'Higgsfield tardó demasiado en dar el costo.' : sinPistas(r.error || r.salida) || 'Higgsfield no dio un costo.';
  });
  for (const [k, v] of cotizaciones) if (v.proyecto === id || Date.now() - v.creada > VIGENCIA) cotizaciones.delete(k);
  const clave = crypto.randomUUID();
  cotizaciones.set(clave, { proyecto: id, creada: Date.now(), huella: p.huella, items });
  return { cotizacion: clave, vence: Date.now() + VIGENCIA, saldo: c.creditos ?? null, items: items.map(({ args, archivos, ...i }) => ({ ...i, archivos: archivos?.map((a) => a.nombre) || [] })) };
}

/* ── aprobar ── */
export async function aprobar({ dir, id, carpetas, cotizacion, ids, total }) {
  const q = cotizaciones.get(cotizacion);
  if (!q || q.proyecto !== id || Date.now() - q.creada > VIGENCIA) throw new ErrorUsuario(409, 'Ese costo ya venció o ya se usó. Vuelve a consultarlo.');
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw new ErrorUsuario(400, 'Elige al menos una generación.');
  const elegidos = ids.map((x) => q.items.find((i) => i.id === x));
  if (elegidos.some((i) => !i || i.error || i.creditos === null)) throw new ErrorUsuario(400, 'Hay una generación sin costo confirmado: no se puede aprobar.');
  const suma = elegidos.reduce((s, i) => s + i.creditos, 0);
  if (typeof total !== 'number' || Math.abs(suma - total) > 0.001) throw new ErrorUsuario(409, 'El total no coincide con lo que se cotizó. Vuelve a consultar el costo.');
  if (trabajando.has(id)) throw new ErrorUsuario(409, 'Ya hay generaciones en curso en este proyecto.');
  if (ocupados.has(id)) throw new ErrorUsuario(409, 'La app está guardando otro cambio. Inténtalo de nuevo. No se gastó nada.');

  // Desde aquí la cotización ya no sirve otra vez, pase lo que pase (así un doble clic no cobra doble).
  cotizaciones.delete(cotizacion);
  trabajando.set(id, null);
  try {
    const ahora = await leerPropuesta(dir, carpetas);
    if (!ahora || ahora.huella !== q.huella) throw new ErrorUsuario(409, 'La propuesta o sus archivos cambiaron después de consultar el costo. Vuelve a consultarlo. No se gastó nada.');
    const c = await cuenta();
    if (!c.sesion) throw new ErrorUsuario(412, 'No pude entrar a tu cuenta de Higgsfield. No se gastó nada.');
    if (typeof c.creditos === 'number' && c.creditos < suma) throw new ErrorUsuario(409, `No te alcanzan los créditos: tienes ${c.creditos} y hacen falta ${suma}. No se gastó nada.`);
    const estado = await leerEstado(dir);
    const ronda = {
      n: estado.rondas.length + 1, fecha: new Date().toISOString(), total: suma, avisada: false,
      items: elegidos.map(({ id: x, descripcion, modelo, creditos }) => ({ id: x, descripcion, modelo, creditos, estado: 'en fila', trabajos: [], archivos: [], detalle: '' })),
      rechazadas: q.items.filter((i) => !ids.includes(i.id)).map((i) => i.id),
    };
    estado.rondas.push(ronda);
    await guardarEstado(dir, estado); // primero queda registrado; si no se puede guardar, no se manda nada
    trabajando.set(id, estado);
    await conReintentos(() => fsp.rename(propuestaDe(dir), path.join(dir, '.tamo', `propuesta-${ronda.n}.json`)));
    const args = new Map(elegidos.map((i) => [i.id, i.args]));
    procesar(dir, id, estado, args).catch((err) => console.error('Generaciones:', err.message)).finally(() => trabajando.delete(id));
    return { ok: true };
  } catch (err) { trabajando.delete(id); throw err; }
}

export async function rechazar({ dir, id }) {
  if (trabajando.has(id) || ocupados.has(id)) throw new ErrorUsuario(409, 'Espera a que termine lo que está en curso.');
  if (!fs.existsSync(propuestaDe(dir))) throw new ErrorUsuario(404, 'No hay ninguna propuesta que descartar.');
  ocupados.add(id);
  try {
    let lista = [];
    try { lista = JSON.parse(await fsp.readFile(propuestaDe(dir), 'utf8')).generaciones; } catch { /* aunque esté mal escrita, se puede descartar */ }
    for (const [k, v] of cotizaciones) if (v.proyecto === id) cotizaciones.delete(k);
    const estado = await leerEstado(dir);
    const n = estado.rondas.length + 1;
    estado.rondas.push({ n, fecha: new Date().toISOString(), total: 0, avisada: false, items: [], rechazadas: (Array.isArray(lista) ? lista : []).map((g) => String(g?.id || '?').slice(0, 41)) });
    await guardarEstado(dir, estado);
    await conReintentos(() => fsp.rename(propuestaDe(dir), path.join(dir, '.tamo', `propuesta-${n}.json`)));
    return { ok: true };
  } finally { ocupados.delete(id); }
}

/* ── generar, esperar y descargar ── */
async function procesar(dir, id, estado, args) {
  const ronda = estado.rondas.at(-1);
  // Los guardados van en fila para que nunca se pisen entre sí.
  let cola = Promise.resolve();
  const guarda = () => { const turno = cola.then(() => guardarEstado(dir, estado)); cola = turno.catch(() => {}); return turno; };
  // Después de enviar algo ya no se abandona: aunque falle el guardado, se espera el resultado y se descarga.
  const guardaSiPuede = () => guarda().catch((e) => console.error(`No se pudo guardar el avance de las generaciones (${e.message}). Trabajos enviados: ${todas(estado).flatMap((i) => i.trabajos).join(', ')}`));

  for (const item of ronda.items.filter((i) => i.estado === 'en fila')) {
    item.estado = 'enviando';
    await guarda(); // si no se puede registrar, se detiene aquí: no se envía a ciegas
    const r = await correr('higgsfield', ['generate', 'create', ...args.get(item.id), '--json'], { ms: 30 * 60000, cwd: dir });
    const trabajos = r.ok ? trabajosDe(r.salida) : [];
    if (trabajos.length) Object.assign(item, { estado: 'generando', trabajos, detalle: '' });
    else if (!r.ok && r.codigo !== null) Object.assign(item, { estado: 'error', detalle: sinPistas(r.error || r.salida) || 'Higgsfield no la aceptó.' });
    else Object.assign(item, { estado: 'sin confirmar', detalle: 'Higgsfield no confirmó si la recibió.' });
    await guardaSiPuede();
  }
  await enTandas(todas(estado).filter((i) => i.estado === 'generando'), 4, async (item) => { await esperarYBajar(dir, item); await guardaSiPuede(); });
  siguienteIntento.set(id, Date.now() + 60000);
}

async function esperarYBajar(dir, item) {
  item.detalle = '';
  const enlaces = [];
  for (const trabajo of item.trabajos) {
    let r = await correr('higgsfield', ['generate', 'wait', trabajo, '--timeout', '30m', '--interval', '5s', '--quiet', '--json'], { ms: 31 * 60000 });
    if (!r.ok) r = await correr('higgsfield', ['generate', 'get', trabajo, '--json'], { ms: 60000 });
    let d = null;
    try { d = JSON.parse(r.salida); if (Array.isArray(d)) d = d.find((x) => x?.id === trabajo) || d[0]; } catch { /* sin respuesta clara */ }
    if (typeof d?.result_url === 'string' && d.result_url) enlaces.push(d.result_url);
    else if (/fail|error|nsfw|cancel|reject/i.test(String(d?.status || ''))) { Object.assign(item, { estado: 'error', detalle: `Higgsfield no la pudo generar (${String(d.status).slice(0, 40)}).` }); return; }
    else { item.detalle = 'Sigue en proceso en Higgsfield. La app lo volverá a revisar sin volver a cobrar.'; return; }
  }
  try {
    const archivos = [];
    for (let k = 0; k < enlaces.length; k++) archivos.push(await bajar(dir, enlaces[k], enlaces.length > 1 ? `${item.id}-${k + 1}` : item.id));
    Object.assign(item, { estado: 'lista', archivos, detalle: '' });
  } catch (e) { item.detalle = `Ya está generada, pero no se pudo descargar (${e.message}). La app lo volverá a intentar sin volver a cobrar.`; }
}

async function bajar(dir, enlace, nombre) {
  const url = new URL(enlace);
  if (url.protocol !== 'https:') throw new Error('el enlace no es seguro');
  const r = await fetch(url, { signal: AbortSignal.timeout(15 * 60000) });
  if (!r.ok || !r.body) throw new Error(`respuesta ${r.status}`);
  const ext = (path.extname(url.pathname).match(/^\.(mp4|webm|mov|png|jpe?g|webp|gif|mp3|wav|m4a|glb)$/i)?.[1] || EXTENSION[(r.headers.get('content-type') || '').split(';')[0]] || 'bin').toLowerCase();
  const carpeta = path.join(dir, 'assets', 'ia');
  await fsp.mkdir(carpeta, { recursive: true });
  let final = `${nombre}.${ext}`;
  for (let k = 2; fs.existsSync(path.join(carpeta, final)); k++) final = `${nombre}-v${k}.${ext}`; // nunca se sobrescribe
  const temporal = path.join(carpeta, `.${final}.parcial`);
  try { await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(temporal)); await conReintentos(() => fsp.rename(temporal, path.join(carpeta, final))); }
  catch (e) { await fsp.rm(temporal, { force: true }); throw e; }
  return `assets/ia/${final}`;
}

/** ¿Hay algo enviándose, generándose o descargándose? Mientras tanto, no se debe reiniciar la app. */
export const hayGeneraciones = () => trabajando.size > 0;

/* ── lo que ve la interfaz ── */
export async function consultarGeneraciones({ dir, id, carpetas }) {
  const propuesta = await leerPropuesta(dir, carpetas);
  // Mientras se genera, se usa lo que hay en memoria: es lo más reciente y no estorba al guardado.
  const enCurso = trabajando.has(id);
  const estado = (enCurso && trabajando.get(id)) || await leerEstado(dir);
  const ronda = estado.rondas.at(-1) || null;
  const items = todas(estado);
  // Si empezó o terminó mientras se leía, se deja para la siguiente consulta: nunca se decide con datos viejos.
  if (ronda && !enCurso && !trabajando.has(id) && !ocupados.has(id)) {
    // La app se cerró a la mitad: lo que ya tiene número de trabajo se retoma (no cuesta). Lo demás NO se reenvía.
    let cambio = false;
    for (const i of items) {
      if (i.estado === 'enviando') { Object.assign(i, { estado: 'sin confirmar', detalle: 'La app se cerró justo al enviarla.' }); cambio = true; }
      if (i.estado === 'en fila') { Object.assign(i, { estado: 'no enviada', detalle: 'La app se cerró antes de enviarla. No se cobró.' }); cambio = true; }
    }
    if (cambio) {
      ocupados.add(id);
      try { await guardarEstado(dir, estado); } finally { ocupados.delete(id); }
    }
    if (!trabajando.has(id) && items.some((i) => i.estado === 'generando') && Date.now() >= (siguienteIntento.get(id) || 0)) {
      trabajando.set(id, estado);
      procesar(dir, id, estado, new Map()).catch((err) => console.error('Generaciones:', err.message)).finally(() => trabajando.delete(id));
    }
  }
  return {
    propuesta: propuesta && { error: propuesta.error, huella: propuesta.huella, items: propuesta.items.map(({ args, archivos, ...i }) => ({ ...i, archivos: archivos?.map((a) => a.nombre) || [] })) },
    ronda: ronda && { ...ronda, items: ronda.items.map(({ trabajos, ...i }) => i) },
    trabajando: trabajando.has(id),
    porLlegar: estado.rondas.flatMap((r) => r.items.filter((i) => i.estado === 'generando').map((i) => ({ ronda: r.n, id: i.id, detalle: i.detalle }))),
    pendiente: Boolean(ronda && !ronda.avisada && !trabajando.has(id) && !ronda.items.some((i) => i.estado === 'generando')),
  };
}

/** Mensaje con el que se le avisa al agente qué pasó con su propuesta. */
export async function mensajeParaAgente(dir) {
  const estado = await leerEstado(dir);
  const ronda = estado.rondas.at(-1);
  if (!ronda || ronda.items.some((i) => ['en fila', 'enviando', 'generando'].includes(i.estado))) throw new ErrorUsuario(409, 'Todavía no hay resultados para avisarle a Claude.');
  const listas = todas(estado).filter((i) => i.estado === 'lista'); // incluye las de rondas anteriores que tardaron en llegar
  const fallas = ronda.items.filter((i) => i.estado !== 'lista');
  return [
    'El usuario ya revisó en la app lo que propusiste en GENERACIONES.json.',
    listas.length ? `\nGeneradas y descargadas hasta ahora:\n${listas.map((i) => `- ${i.id}: ${i.archivos.join(', ')}`).join('\n')}` : '\nNo se generó ninguna.',
    ronda.rechazadas.length ? `\nNo aprobadas (no las vuelvas a pedir igual; resuélvelo sin gastar créditos): ${ronda.rechazadas.join(', ')}` : '',
    fallas.length ? `\nNo salieron:\n${fallas.map((i) => `- ${i.id}: ${i.estado}. ${i.detalle}`).join('\n')}\nNo propongas repetirlas por tu cuenta: explícale al usuario qué pasó.` : '',
    '\nContinúa con el encargo usando lo que ya está en assets/ia/. Si de verdad necesitas otra ronda, escribe un GENERACIONES.json nuevo y termina tu turno.',
  ].filter(Boolean).join('\n');
}
export async function marcarAvisada(dir) {
  const estado = await leerEstado(dir);
  if (estado.rondas.length) { estado.rondas.at(-1).avisada = true; await guardarEstado(dir, estado); }
}

/* ── catálogo de modelos: el agente no tiene sesión, así que lo lee de archivos ── */
async function armarCatalogo(destino) {
  const modelos = [];
  for (const tipo of ['image', 'video']) {
    const r = await correr('higgsfield', ['model', 'list', `--${tipo}`, '--json'], { ms: 30000 });
    if (!r.ok) throw new ErrorUsuario(412, r.existe ? 'No pude entrar a tu cuenta de Higgsfield. Inicia sesión en la sección Cuentas.' : 'No encontré la herramienta de Higgsfield. Revisa la sección Cuentas.');
    for (const m of JSON.parse(r.salida)) if (/^[a-z0-9][a-z0-9_]{1,60}$/.test(m?.job_type || '')) modelos.push({ id: m.job_type, nombre: String(m.display_name || '').replace(/[|\r\n]/g, ' ').slice(0, 80), tipo: tipo === 'image' ? 'imagen' : 'video' });
  }
  const temporal = `${destino}.nuevo`;
  await fsp.rm(temporal, { recursive: true, force: true });
  await fsp.mkdir(temporal, { recursive: true });
  const con = new Set();
  await enTandas(modelos, 8, async (m) => {
    const r = await correr('higgsfield', ['model', 'get', m.id], { ms: 30000 });
    if (r.ok && r.salida) { await fsp.writeFile(path.join(temporal, `${m.id}.txt`), r.salida); con.add(m.id); }
  });
  if (!con.size) throw new ErrorUsuario(502, 'Higgsfield no respondió con sus modelos. Inténtalo de nuevo en un momento.');
  await fsp.writeFile(path.join(temporal, 'INDICE.md'), `# Modelos disponibles en la cuenta del usuario\n\nLos parámetros de cada uno están en \`<modelo>.txt\`. Lee solo los que vayas a usar.\n\n| modelo | nombre | tipo |\n| --- | --- | --- |\n${modelos.filter((m) => con.has(m.id)).map((m) => `| ${m.id} | ${m.nombre} | ${m.tipo} |`).join('\n')}\n`);
  await fsp.rm(destino, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  await conReintentos(() => fsp.rename(temporal, destino));
}

let filaCatalogo = Promise.resolve();
/** Deja el catálogo en <proyecto>/.tamo/modelos-ia/. Se actualiza, como mucho, una vez al día. De uno en uno, para que no choquen. */
export function prepararCatalogo(dirProyectos, dir) {
  const turno = filaCatalogo.then(() => dejarCatalogo(dirProyectos, dir));
  filaCatalogo = turno.catch(() => {});
  return turno;
}
async function dejarCatalogo(dirProyectos, dir) {
  const comun = path.join(dirProyectos, '.modelos-ia');
  let edad = Infinity;
  try { edad = Date.now() - (await fsp.stat(path.join(comun, 'INDICE.md'))).mtimeMs; } catch { /* todavía no existe */ }
  if (edad > 24 * 3600 * 1000) {
    try { await armarCatalogo(comun); } catch (e) { if (edad === Infinity) throw e; } // sin conexión, sirve el catálogo anterior
  }
  await conReintentos(() => fsp.cp(comun, path.join(dir, '.tamo', 'modelos-ia'), { recursive: true, force: true }));
}
