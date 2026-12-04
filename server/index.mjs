// TAMO CREATOR · servidor local.
// Solo escucha en 127.0.0.1 y solo atiende a su propia página. No guarda llaves y no gasta nada por su cuenta:
// todo lo que cuesta pasa por las herramientas donde el usuario ya inició sesión, y solo después de que lo confirma.
//
//   procesos.mjs    arrancar y detener programas
//   permisos.mjs    qué puede hacer Claude en cada proyecto
//   agente.mjs      poner a trabajar a Claude, ver su avance, responderle y detenerlo
//   higgsfield.mjs  cotizar, aprobar y descargar IA generativa

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLATAFORMAS, ESFUERZOS } from '../src/data/opciones.js';
import { correr, resolver } from './procesos.mjs';
import { escribirPermisos, carpetasDe, necesita, accesoDe } from './permisos.mjs';
import * as agente from './agente.mjs';
import * as hf from './higgsfield.mjs';
import * as cuentas from './cuentas.mjs';
import { normalizarStoryboard, limpiarJson } from '../src/lib/storyboard.js';
import { NOMBRE_REFERENCIA } from '../src/lib/referencias.js';

const { ErrorUsuario } = agente;
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROD = process.argv.includes('--prod');

// .env mínimo (sin dependencias)
try {
  for (const linea of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
} catch { /* sin .env: normal */ }

const PUERTO = Number(process.env.PUERTO || process.env.PORT || 5180);
const DIR_PROYECTOS = path.resolve(process.env.TAMO_PROYECTOS || path.join(RAIZ, 'proyectos')); // otra carpeta solo para pruebas
const DIR_PARAMS_COLAB = path.join(RAIZ, 'colaboradores', 'jriesgo', 'parametros');
const DIR_PARAMS_BASE = path.join(RAIZ, 'src', 'data', 'parametros');
const ANFITRIONES = new Set([`localhost:${PUERTO}`, `127.0.0.1:${PUERTO}`]);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8',
};

/* ── utilidades ── */
const json = (res, codigo, datos) => {
  res.writeHead(codigo, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(datos));
};
const idSeguro = (id) => (typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,60}$/.test(id) ? id : null);
const nombreSeguro = (n) => (typeof n === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,80}\.(md|json|png|txt)$/.test(n) ? n : null);
const primeraLinea = (t) => (t.split(/\r?\n/).find((l) => l.trim()) || '').trim().slice(0, 90);

async function cuerpo(req, limite = 40 * 1024 * 1024) {
  const partes = []; let total = 0;
  for await (const p of req) { total += p.length; if (total > limite) throw new ErrorUsuario(413, 'Es demasiada información para guardarla de una vez.'); partes.push(p); }
  const texto = Buffer.concat(partes).toString('utf8');
  try { return texto ? JSON.parse(texto) : {}; } catch { throw new ErrorUsuario(400, 'La solicitud no es válida.'); }
}

async function abrirProyecto(valor) {
  const id = idSeguro(valor);
  if (!id) throw new ErrorUsuario(400, 'Identificador inválido.');
  const dir = path.join(DIR_PROYECTOS, id);
  try { return { id, dir, p: JSON.parse(await fsp.readFile(path.join(dir, 'proyecto.json'), 'utf8')) }; }
  catch { throw new ErrorUsuario(404, 'No existe ese proyecto.'); }
}

/* ── estado de las conexiones ── */
function hyperframes() {
  let version = null;
  try { version = JSON.parse(fs.readFileSync(path.join(RAIZ, 'node_modules', 'hyperframes', 'package.json'), 'utf8')).version; } catch { /* falta npm install */ }
  const casa = os.homedir();
  const dirClaude = process.env.CLAUDE_CONFIG_DIR || path.join(casa, '.claude');
  const tiene = (...ruta) => fs.existsSync(path.join(...ruta, 'skills', 'hyperframes', 'SKILL.md'));
  let plugin = false;
  try { plugin = /"hyperframes@/.test(fs.readFileSync(path.join(dirClaude, 'plugins', 'installed_plugins.json'), 'utf8')); } catch { /* sin plugins */ }
  return { version, skillClaude: plugin || tiene(dirClaude), skillCodex: tiene(casa, '.agents') || tiene(process.env.CODEX_HOME || path.join(casa, '.codex')) };
}

let cacheEstado = null;
async function estado(forzar) {
  if (cacheEstado && !forzar && Date.now() - cacheEstado.t < 60000) return cacheEstado.v;
  const [claude, sesion, codex, sesionCodex, cuenta, ffmpeg] = await Promise.all([
    correr('claude', ['--version']), agente.sesionClaude(), correr('codex', ['--version']), cuentas.sesionDe('codex'), hf.cuenta(), correr('ffmpeg', ['-version']),
  ]);
  const h = hyperframes();
  const v = {
    plataforma: process.platform,
    node: process.version,
    herramientas: {
      claude: { ok: claude.ok, sesion: sesion.sesion, llave: /key/i.test(sesion.metodo || ''), detalle: claude.ok ? primeraLinea(claude.salida) : null },
      codex: { ok: codex.ok, sesion: sesionCodex.sesion, detalle: codex.ok ? primeraLinea(codex.salida) : null },
      higgsfield: { ok: cuenta.instalado, sesion: cuenta.sesion, cuenta: cuenta.sesion ? { creditos: cuenta.creditos, plan: cuenta.plan } : null, llaveEnv: Boolean(process.env.HIGGSFIELD_API_KEY) },
      hyperframes: { ok: Boolean(h.version), detalle: h.version ? `hyperframes@${h.version}` : null, skillClaude: h.skillClaude, skillCodex: h.skillCodex },
      ffmpeg: { ok: ffmpeg.ok, detalle: ffmpeg.ok ? primeraLinea(ffmpeg.salida).replace(/ Copyright.*/, '') : null },
    },
  };
  cacheEstado = { t: Date.now(), v };
  return v;
}

/** Revisa que no falte nada ANTES de gastar, y dice qué podrá hacer Claude. */
async function revisarListo(dir, p) {
  const { carpetas, resumen } = await escribirPermisos(dir, p, RAIZ);
  const errores = [], avisos = [], faltaSesion = []; // faltaSesion: la interfaz ofrece iniciar sesión ahí mismo
  const h = hyperframes();
  if (p.plataforma !== 'claude') errores.push('Con Codex, la producción se inicia desde la terminal.');
  else {
    const c = await agente.sesionClaude();
    if (!c.instalado) errores.push('No encontré Claude Code. Revisa la sección Cuentas.');
    else if (c.sesion === false) faltaSesion.push('claude'), errores.push('Claude Code no tiene una sesión iniciada en esta computadora. La sesión de la app de Claude es distinta. Inicia sesión para continuar.');
    else if (c.sesion === null) avisos.push('No pude comprobar si Claude Code tiene una sesión iniciada. Si no la tiene, no podrá empezar.');
    if (/key/i.test(c.metodo || '') && p.plan !== 'api') avisos.push('Claude Code está usando una llave de API: se cobra aparte de tu plan.');
  }
  if (!resolver('ffmpeg')) errores.push('Falta FFmpeg: sin él no se puede exportar el video. Revisa la sección Cuentas.');
  if (p.motor === 'hyperframes') {
    if (!h.version) errores.push('Falta Hyperframes. En la carpeta de la app, corre: npm install');
    if (p.plataforma === 'codex' ? !h.skillCodex : !h.skillClaude) errores.push('Falta la skill de Hyperframes. En la carpeta de la app, corre: npm run instalar-skills');
  }
  for (const c of carpetas) if (c.error) errores.push(`Carpeta de ${c.nombre}${c.ruta ? ` (${c.ruta})` : ''}: ${c.error}`);
  if (p.audio === 'carpeta' && !String(p.carpetaAudio || '').trim()) avisos.push('No indicaste tu carpeta de sonidos: el video saldrá sin audio.');
  if (necesita(p, 'higgsfield')) {
    const c = await hf.cuenta();
    if (!c.instalado) errores.push('Este tipo de video necesita Higgsfield y no lo encontré. Revisa la sección Cuentas.');
    else if (c.sesion === false) faltaSesion.push('higgsfield'), errores.push('Este tipo de video necesita Higgsfield y no tiene una sesión iniciada.');
    else if (!c.sesion) errores.push('No pude comprobar tu cuenta de Higgsfield. Revisa tu conexión a internet y vuelve a intentarlo.');
  }
  return { errores, avisos, faltaSesion, ...resumen, acceso: accesoDe(p) };
}

/* ── parámetros de corrección (los aporta jriesgo; hay un ejemplo de respaldo) ── */
async function parametros() {
  const leer = async (dir) => {
    let archivos = [];
    try { archivos = (await fsp.readdir(dir)).filter((a) => a.endsWith('.json')).sort(); } catch { return []; }
    const grupos = [];
    for (const a of archivos) {
      try {
        const d = JSON.parse(await fsp.readFile(path.join(dir, a), 'utf8'));
        for (const g of Array.isArray(d.grupos) ? d.grupos : []) grupos.push({ ...g, archivo: a });
      } catch (e) { grupos.push({ id: a, titulo: a, error: `No se pudo leer: ${e.message}`, controles: [], archivo: a }); }
    }
    return grupos;
  };
  const colab = await leer(DIR_PARAMS_COLAB);
  if (colab.length) return { origen: 'colaboradores/jriesgo/parametros', esEjemplo: false, grupos: colab };
  return { origen: 'src/data/parametros', esEjemplo: true, grupos: await leer(DIR_PARAMS_BASE) };
}

/* ── proyectos ── */
async function listarProyectos() {
  let dirs = [];
  try { dirs = await fsp.readdir(DIR_PROYECTOS, { withFileTypes: true }); } catch { return []; }
  const lista = [];
  for (const d of dirs) {
    if (!d.isDirectory() || !idSeguro(d.name)) continue;
    try {
      const p = JSON.parse(await fsp.readFile(path.join(DIR_PROYECTOS, d.name, 'proyecto.json'), 'utf8'));
      lista.push({ id: d.name, nombre: p.nombre || d.name, tipo: p.tipo, actualizado: p.actualizado, etapa: p.etapa || 'brief' });
    } catch { /* carpeta sin proyecto.json */ }
  }
  return lista.sort((a, b) => String(b.actualizado).localeCompare(String(a.actualizado)));
}

async function videosDe(id) {
  try {
    const dir = path.join(DIR_PROYECTOS, id, 'exports');
    const archivos = (await fsp.readdir(dir)).filter((a) => /\.(mp4|webm|mov)$/i.test(a)).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    // `t`: cuándo se escribió, para saber si salió de la producción que acaba de terminar.
    return Promise.all(archivos.map(async (a) => ({ nombre: a, url: `/media/${id}/${encodeURIComponent(a)}`, t: (await fsp.stat(path.join(dir, a)).catch(() => null))?.mtimeMs || 0 })));
  } catch { return []; }
}

/**
 * Copia al proyecto los cuadros de la muestra del estilo elegido (referencias/estilo-<id>.jpg) para que el agente
 * vea cómo se ve. Si todavía no hay hoja de cuadros, usa la portada. Si no hay ninguna, el brief lo sigue describiendo.
 */
async function copiarReferenciaEstilo(dir, estilo) {
  if (!/^[a-z0-9-]{1,40}$/.test(String(estilo || '')) || estilo === 'propia') return; // la referencia propia ya está en referencias/
  const destino = path.join(dir, 'referencias', `estilo-${estilo}.jpg`);
  for (const origen of [`${estilo}-cuadros.jpg`, `${estilo}.jpg`].map((a) => path.join(RAIZ, 'public', 'estilos', a))) {
    try { await fsp.mkdir(path.dirname(destino), { recursive: true }); await fsp.copyFile(origen, destino); return; } catch { /* sigue con la siguiente */ }
  }
}

/**
 * «Tu propia referencia»: guarda las imágenes que preparó la página (JPEG, ya reducidas) en referencias/ y quita
 * las que el usuario ya no usa. Devuelve los nombres que se escribieron.
 */
async function guardarReferencias(dir, proyecto, referencias) {
  const escritas = [], carpeta = path.join(dir, 'referencias');
  for (const [nombre, dataUrl] of Object.entries(referencias || {})) {
    const b = NOMBRE_REFERENCIA.test(nombre) && typeof dataUrl === 'string' && dataUrl.length < 6e6 && dataUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
    if (!b) continue;
    await fsp.mkdir(carpeta, { recursive: true });
    await fsp.writeFile(path.join(carpeta, nombre), Buffer.from(b[1], 'base64'));
    escritas.push(nombre);
  }
  if (proyecto && Array.isArray(proyecto.referenciasPropias)) {
    const usadas = new Set(proyecto.referenciasPropias.map((x) => x?.archivo));
    let hay = [];
    try { hay = await fsp.readdir(carpeta); } catch { /* sin carpeta */ }
    for (const a of hay) if (NOMBRE_REFERENCIA.test(a) && !usadas.has(a)) await fsp.rm(path.join(carpeta, a), { force: true });
  }
  return escritas;
}

/** Guarda proyecto.json, los documentos que arma la interfaz (BRIEF.md, PROMPT.md…), las capturas y las referencias propias. */
async function guardarProyecto(req, res, id) {
  const dir = path.join(DIR_PROYECTOS, id);
  const { proyecto, archivos = {}, imagenes = {}, referencias = {} } = await cuerpo(req);
  await fsp.mkdir(path.join(dir, 'exports'), { recursive: true });
  await fsp.mkdir(path.join(dir, 'assets'), { recursive: true });
  if (proyecto) {
    await fsp.writeFile(path.join(dir, 'proyecto.json'), JSON.stringify({ ...proyecto, id, actualizado: new Date().toISOString() }, null, 2));
    await escribirPermisos(dir, proyecto, RAIZ); // también los usa el comando de la terminal
    await copiarReferenciaEstilo(dir, proyecto.estilo);
    // En segundo plano y gratis: deja listos los modelos para cuando el agente los necesite.
    if (necesita(proyecto, 'higgsfield')) hf.prepararCatalogo(DIR_PROYECTOS, dir).catch(() => { /* se avisa al revisar antes de producir */ });
  }
  for (const [nombre, texto] of Object.entries(archivos)) {
    const n = nombreSeguro(nombre);
    if (n && n !== 'proyecto.json' && typeof texto === 'string') await fsp.writeFile(path.join(dir, n), texto);
  }
  const escritas = [];
  if (Object.keys(imagenes).length) await fsp.mkdir(path.join(dir, 'correcciones'), { recursive: true });
  for (const [nombre, dataUrl] of Object.entries(imagenes)) {
    const n = nombreSeguro(nombre);
    const b = typeof dataUrl === 'string' && dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
    if (n && b) { await fsp.writeFile(path.join(dir, 'correcciones', n), Buffer.from(b[1], 'base64')); escritas.push(n); }
  }
  const refs = await guardarReferencias(dir, proyecto, referencias);
  return json(res, 200, { ok: true, id, carpeta: dir, imagenes: escritas, referencias: refs });
}

/** Sirve un archivo con soporte de rangos (necesario para moverse en el video). */
function servirArchivo(req, res, ruta) {
  fs.stat(ruta, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('No encontrado'); }
    const tipo = MIME[path.extname(ruta).toLowerCase()] || 'application/octet-stream';
    const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (rango) {
      const ini = rango[1] ? Number(rango[1]) : 0;
      const fin = rango[2] ? Math.min(Number(rango[2]), st.size - 1) : st.size - 1;
      if (ini > fin || ini >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': tipo, 'Content-Range': `bytes ${ini}-${fin}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': fin - ini + 1 });
      return fs.createReadStream(ruta, { start: ini, end: fin }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(ruta).pipe(res);
  });
}

/* ── producir y responder: lo único que consume la cuenta de Claude ── */
const modeloValido = (m) => PLATAFORMAS.claude.modelos.some((x) => x.id === m);
const esfuerzoValido = (e) => ESFUERZOS.some((x) => x.id === e);
const exigirConfirmacion = (valor, que) => { if (valor !== true) throw new ErrorUsuario(400, `Falta tu confirmación: ${que}.`); };

async function ejecutar(req, res) {
  const { id, archivo, modelo, esfuerzo, confirmado, acceso: pedido, estimado } = await cuerpo(req);
  const arch = nombreSeguro(archivo);
  if (!arch?.endsWith('.md')) throw new ErrorUsuario(400, 'El archivo del encargo no es válido.');
  if (!modeloValido(modelo) || !esfuerzoValido(esfuerzo)) throw new ErrorUsuario(400, 'Modelo o esfuerzo no reconocido.');
  exigirConfirmacion(confirmado, 'esta acción consume uso de tu cuenta de Claude');
  const pr = await abrirProyecto(id);
  // El acceso completo se confirma aparte: la página debe decir que lo mostró. Si no coincide, no se lanza nada.
  const acceso = accesoDe(pr.p);
  if ((pedido === 'completo' ? 'completo' : 'protegido') !== acceso) throw new ErrorUsuario(409, 'Cambió el nivel de acceso de este proyecto. Revisa lo que podrá hacer Claude y vuelve a confirmar.');
  const lugar = agente.reservar({ dir: pr.dir, id: pr.id, nombre: pr.p.nombre });
  try {
    const { errores } = await revisarListo(pr.dir, pr.p);
    if (errores.length) throw new ErrorUsuario(412, `No se empezó ni se gastó nada. ${errores.join(' ')}`);
    if (necesita(pr.p, 'higgsfield')) await hf.prepararCatalogo(DIR_PROYECTOS, pr.dir);
    let mensaje;
    try { mensaje = await fsp.readFile(path.join(pr.dir, arch), 'utf8'); } catch { throw new ErrorUsuario(404, 'No existe ese archivo en el proyecto.'); }
    return json(res, 202, await agente.arrancar(lugar, { archivo: arch, modelo, esfuerzo, mensaje, acceso, estimado }));
  } catch (e) { agente.soltar(lugar); throw e; }
}

/* ── storyboard con IA: Claude lo escribe (STORYBOARD.json) y el usuario lo corrige en el Preview ── */
/**
 * Usa la misma ventana de producción (una sola tarea a la vez, con avance y «Detener»), pero siempre con acceso
 * protegido: para escribir un storyboard no necesita nada fuera del proyecto.
 */
async function storyboardConIA(req, res, pr) {
  const { modelo, esfuerzo, confirmado, estimado } = await cuerpo(req);
  if (!modeloValido(modelo) || !esfuerzoValido(esfuerzo)) throw new ErrorUsuario(400, 'Modelo o esfuerzo no reconocido.');
  exigirConfirmacion(confirmado, 'escribir el storyboard con Claude consume uso de tu cuenta');
  if (pr.p.plataforma !== 'claude') throw new ErrorUsuario(400, 'Con Codex, el storyboard se pide desde la terminal.');
  const lugar = agente.reservar({ dir: pr.dir, id: pr.id, nombre: pr.p.nombre });
  try {
    const c = await agente.sesionClaude();
    if (!c.instalado) throw new ErrorUsuario(412, 'No se empezó ni se gastó nada. No encontré Claude Code: revisa la sección Cuentas.');
    if (c.sesion === false) throw new ErrorUsuario(412, 'No se empezó ni se gastó nada. Claude Code no tiene una sesión iniciada en esta computadora: inicia sesión en la sección Cuentas.');
    let mensaje;
    try { mensaje = await fsp.readFile(path.join(pr.dir, 'STORYBOARD.md'), 'utf8'); } catch { throw new ErrorUsuario(404, 'Falta el encargo del storyboard. Vuelve a intentarlo.'); }
    await escribirPermisos(pr.dir, pr.p, RAIZ);
    // El anterior se quita: así lo que aparezca después es lo que escribió esta vez.
    await fsp.rm(path.join(pr.dir, 'STORYBOARD.json'), { force: true });
    return json(res, 202, await agente.arrancar(lugar, { archivo: 'STORYBOARD.md', modelo, esfuerzo, mensaje, acceso: 'protegido', estimado }));
  } catch (e) { agente.soltar(lugar); throw e; }
}

/** Lo que escribió la IA, ya revisado. `t` = cuándo lo escribió (para no volver a ponerlo si ya se usó). */
async function leerStoryboard(dir) {
  const ruta = path.join(dir, 'STORYBOARD.json');
  let st;
  try { st = await fsp.stat(ruta); } catch { return { t: null }; }
  if (st.size > 512 * 1024) return { t: st.mtimeMs, error: 'El STORYBOARD.json que dejó la IA es demasiado grande para usarlo.' };
  try { return { t: st.mtimeMs, ...normalizarStoryboard(JSON.parse(limpiarJson(await fsp.readFile(ruta, 'utf8')))) }; }
  catch (e) { return { t: st.mtimeMs, error: `La IA dejó un STORYBOARD.json que no se puede usar (${e instanceof SyntaxError ? 'no es un JSON válido' : e.message}). Vuelve a pedirlo o escribe tus escenas a mano.` }; }
}

async function responder(req, res) {
  const { id, texto, generaciones, confirmado, estimado } = await cuerpo(req);
  exigirConfirmacion(confirmado, 'responder también consume uso de tu cuenta de Claude');
  const pr = await abrirProyecto(id);
  const lugar = agente.reservar({ dir: pr.dir, id: pr.id, nombre: pr.p.nombre });
  try {
    const previa = await agente.ultima(pr.dir);
    if (!previa?.sesion || !previa.conversacion || !modeloValido(previa.modelo) || !esfuerzoValido(previa.esfuerzo)) throw new ErrorUsuario(409, 'En este proyecto no hay una conversación con Claude que se pueda continuar.');
    const mensaje = generaciones ? await hf.mensajeParaAgente(pr.dir) : String(texto ?? '').trim();
    if (!mensaje || mensaje.length > 12000) throw new ErrorUsuario(400, 'Escribe tu respuesta (máximo 12,000 caracteres).');
    await escribirPermisos(pr.dir, pr.p, RAIZ);
    // Sigue con el acceso con que empezó la conversación, salvo que el proyecto ahora sea protegido: bajar es inmediato, subir pide empezar de nuevo.
    const acceso = previa.acceso === 'completo' && accesoDe(pr.p) === 'completo' ? 'completo' : 'protegido';
    const e = await agente.arrancar(lugar, { archivo: previa.archivo, modelo: previa.modelo, esfuerzo: previa.esfuerzo, mensaje, previa, acceso, estimado, tuMensaje: generaciones ? 'Le avisaste a Claude qué pasó con las generaciones.' : mensaje });
    if (generaciones) await hf.marcarAvisada(pr.dir);
    return json(res, 202, e);
  } catch (e) { agente.soltar(lugar); throw e; }
}

/* ── API ── */
async function api(req, res, url) {
  const ruta = url.pathname, GET = req.method === 'GET', POST = req.method === 'POST';
  if (GET && ruta === '/api/estado') return json(res, 200, await estado(url.searchParams.has('forzar')));
  if (GET && ruta === '/api/parametros') return json(res, 200, await parametros());
  if (GET && ruta === '/api/proyectos') return json(res, 200, await listarProyectos());

  if (GET && ruta === '/api/ejecucion') {
    const id = idSeguro(url.searchParams.get('proyecto'));
    const desde = Number(url.searchParams.get('desde')) || 0;
    return json(res, 200, { activa: agente.enCurso(), generando: hf.hayGeneraciones(), proyecto: id ? await agente.consultar(path.join(DIR_PROYECTOS, id), id, desde) : null });
  }
  if (POST && ruta === '/api/ejecutar') return ejecutar(req, res);
  if (POST && ruta === '/api/responder') return responder(req, res);
  if (POST && ruta === '/api/detener') {
    await cuerpo(req);
    const r = await agente.detener();
    if (!r.detenido) throw new ErrorUsuario(500, `No pude comprobar que Claude se detuvo. Ciérralo desde el Administrador de tareas (proceso ${r.pid}): puede seguir gastando.`);
    return json(res, 200, r);
  }

  // Cuentas: iniciar sesión, ver si ya terminó, cancelar y cerrar sesión.
  const mc = ruta.match(/^\/api\/cuentas\/([a-z]+)(?:\/(entrar|cancelar|salir))?$/);
  if (mc) {
    const [, id, accion] = mc;
    if (GET && !accion) return json(res, 200, await cuentas.consultar(id));
    if (POST && accion === 'entrar') { await cuerpo(req); return json(res, 202, await cuentas.iniciar(id, () => { cacheEstado = null; })); }
    if (POST && accion === 'cancelar') { await cuerpo(req); return json(res, 200, await cuentas.cancelar(id)); }
    if (POST && accion === 'salir') {
      const { confirmado } = await cuerpo(req);
      exigirConfirmacion(confirmado, 'cerrar la sesión');
      try { return json(res, 200, await cuentas.cerrar(id)); } finally { cacheEstado = null; }
    }
  }

  const m = ruta.match(/^\/api\/proyectos\/([^/]+)(?:\/([a-z]+))?$/);
  if (m) {
    const id = idSeguro(m[1]), parte = m[2];
    if (!id) throw new ErrorUsuario(400, 'Identificador inválido.');
    if (POST && !parte) return guardarProyecto(req, res, id);
    const pr = await abrirProyecto(id);
    if (GET && !parte) return json(res, 200, { ...pr.p, id, videos: await videosDe(id), carpeta: pr.dir });
    if (GET && parte === 'listo') return json(res, 200, await revisarListo(pr.dir, pr.p));
    if (GET && parte === 'storyboard') return json(res, 200, await leerStoryboard(pr.dir));
    if (POST && parte === 'storyboard') return storyboardConIA(req, res, pr);

    // Solo las grabaciones del usuario se pueden subir a Higgsfield (además de lo que esté en el proyecto).
    const base = { dir: pr.dir, id, carpetas: carpetasDe(pr.p, RAIZ).filter((c) => !c.error && c.nombre === 'grabaciones').map((c) => c.ruta) };
    if (GET && parte === 'generaciones') return json(res, 200, await hf.consultarGeneraciones(base));
    if (POST && parte === 'cotizar') { await cuerpo(req); return json(res, 200, await hf.cotizar(base)); }
    if (POST && parte === 'rechazar') { await cuerpo(req); return json(res, 200, await hf.rechazar(base)); }
    if (POST && parte === 'aprobar') {
      const { cotizacion, ids, total, confirmado } = await cuerpo(req);
      exigirConfirmacion(confirmado, 'esta acción gasta créditos de tu cuenta de Higgsfield');
      return json(res, 202, await hf.aprobar({ ...base, cotizacion, ids, total }));
    }
  }
  return json(res, 404, { error: 'Ruta desconocida' });
}

/* ── arranque ── */
let vite = null;
if (!PROD) {
  const { createServer } = await import('vite');
  vite = await createServer({ root: RAIZ, server: { middlewareMode: true, hmr: { port: PUERTO + 1 } }, appType: 'spa' });
}

/** Solo se atiende a la propia página: otra página abierta en el navegador no puede dar órdenes ni gastar. */
function permitido(req) {
  const { host, origin } = req.headers;
  if (!ANFITRIONES.has(host)) return false;
  if (origin && !ANFITRIONES.has(origin.replace(/^http:\/\//, ''))) return false;
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const sitio = req.headers['sec-fetch-site'];
  return /^application\/json\b/i.test(req.headers['content-type'] || '') && (!sitio || sitio === 'same-origin');
}

const servidor = http.createServer(async (req, res) => {
  try {
    if (!permitido(req)) { res.writeHead(403); return res.end('No permitido'); }
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (url.pathname.startsWith('/media/')) {
      const [, , id, ...resto] = url.pathname.split('/');
      // Las referencias propias se ven en el Preview y en el asistente (solo esas imágenes, nada más de la carpeta).
      if (resto[0] === 'ref' && resto.length === 2 && idSeguro(id) && NOMBRE_REFERENCIA.test(resto[1])) return servirArchivo(req, res, path.join(DIR_PROYECTOS, id, 'referencias', resto[1]));
      const nombre = decodeURIComponent(resto.join('/'));
      if (!idSeguro(id) || !/^[^/\\]+\.(mp4|webm|mov)$/i.test(nombre) || nombre.includes('..')) { res.writeHead(400); return res.end('Ruta inválida'); }
      return servirArchivo(req, res, path.join(DIR_PROYECTOS, id, 'exports', nombre));
    }
    if (vite) return vite.middlewares(req, res, () => { res.writeHead(404); res.end('No encontrado'); });
    const dist = path.join(RAIZ, 'dist');
    let archivo = path.normalize(path.join(dist, decodeURIComponent(url.pathname)));
    if (archivo !== dist && !archivo.startsWith(dist + path.sep)) { res.writeHead(400); return res.end(); }
    if (!fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) archivo = path.join(dist, 'index.html');
    return servirArchivo(req, res, archivo);
  } catch (e) {
    if (!(e instanceof ErrorUsuario)) console.error(e);
    if (!res.headersSent) json(res, e instanceof ErrorUsuario ? e.codigo : 500, { error: e.message });
    else res.end();
  }
});

// Si el servidor se cierra (o falla), también se detiene Claude: nunca queda trabajando sin control.
process.on('exit', () => { agente.cerrarTodo(); cuentas.cerrarTodo(); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(s, () => process.exit(0));

servidor.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `\n  El puerto ${PUERTO} ya está en uso: lo más probable es que TAMO CREATOR ya esté abierto en http://localhost:${PUERTO}\n` : e);
  process.exit(1);
});
servidor.listen(PUERTO, '127.0.0.1', () => {
  console.log(`\n  TAMO CREATOR listo en  http://localhost:${PUERTO}\n  (solo esta computadora; Ctrl+C para cerrar)\n`);
});
