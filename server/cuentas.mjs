// Iniciar y cerrar sesión en las herramientas, desde la app.
//
// Lo hace el programa oficial de cada servicio: abre su página en tu navegador, tú entras ahí con tu cuenta y él
// guarda la sesión en esta computadora. TAMO CREATOR nunca ve contraseñas ni llaves: solo abre ese proceso,
// pregunta si ya hay sesión y, si lo pides, la cierra.

import { correr, resolver, lanzar, matarArbol, matarYa } from './procesos.mjs';
import { entornoParaClaude, sesionClaude, enCurso, ErrorUsuario } from './agente.mjs';
import * as hf from './higgsfield.mjs';

const MAXIMO = 10 * 60 * 1000; // si no terminas en 10 minutos, se cancela solo
const ENLACES = /https:\/\/[^\s"'<>]+/g;
const sinColores = (t) => t.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

export const HERRAMIENTAS = {
  // Claude Code no muestra su enlace: el que imprime lleva a pegar un código, y la app no tiene dónde recibirlo.
  claude: { programa: 'claude', entrar: ['auth', 'login'], salir: ['auth', 'logout'], env: entornoParaClaude },
  // Solo se ofrece un enlace si es de la página oficial del servicio.
  codex: { programa: 'codex', entrar: ['login'], salir: ['logout'], sitio: /(^|\.)openai\.com$/i },
  higgsfield: { programa: 'higgsfield', entrar: ['auth', 'login'], salir: ['auth', 'logout'], sitio: /(^|\.)higgsfield\.ai$/i },
};

const inicios = new Map(); // herramienta → inicio de sesión en curso o terminado
const herramienta = (id) => {
  if (!Object.hasOwn(HERRAMIENTAS, id)) throw new ErrorUsuario(404, 'No conozco esa herramienta.');
  return HERRAMIENTAS[id];
};

/** ¿Está instalada y tiene sesión? sesion: true, false o null (no se pudo comprobar). Consultas gratuitas. */
export async function sesionDe(id) {
  herramienta(id);
  if (id === 'claude') return sesionClaude();
  if (id === 'higgsfield') { const c = await hf.cuenta(); return { instalado: c.instalado, sesion: c.sesion }; }
  const r = await correr('codex', ['login', 'status'], { ms: 20000 });
  if (!r.existe) return { instalado: false, sesion: false };
  const texto = `${r.salida}\n${r.error}`;
  return { instalado: true, sesion: /Not logged in/i.test(texto) ? false : /Logged in/i.test(texto) ? true : null };
}

/** El primer enlace del texto que sea de la página oficial. */
function enlaceOficial(texto, sitio) {
  for (const [url] of sinColores(texto).matchAll(ENLACES)) {
    try { const u = new URL(url); if (u.protocol === 'https:' && sitio.test(u.hostname)) return u.href; } catch { /* no es un enlace válido */ }
  }
  return null;
}

const vista = (e) => (e ? {
  estado: e.estado, segundos: Math.round(((e.fin || Date.now()) - e.inicio) / 1000), enlace: e.enlace || null, mensaje: e.mensaje || '',
} : null);

export async function consultar(id) {
  herramienta(id);
  const e = inicios.get(id);
  // Mientras esperas en el navegador no hace falta preguntar: al terminar, se comprueba.
  if (e?.estado === 'esperando') return { id, instalado: true, sesion: null, inicio: vista(e) };
  return { id, ...(await sesionDe(id)), inicio: vista(e) };
}

/** No se cambia de sesión a la mitad de un trabajo que usa esa cuenta. */
function revisarOcupado(id, que) {
  if (id === 'claude' && enCurso()) throw new ErrorUsuario(409, `Claude está trabajando en una producción. Espera a que termine o detenla antes de ${que}.`);
  if (id === 'higgsfield' && hf.hayGeneraciones()) throw new ErrorUsuario(409, `Hay generaciones de Higgsfield en curso. Espera a que terminen antes de ${que}.`);
}

export async function iniciar(id, alCambiar = () => {}) {
  const h = herramienta(id);
  const previo = inicios.get(id);
  if (previo?.estado === 'esperando') return vista(previo); // ya está abierto: no se abre otro navegador
  revisarOcupado(id, 'cambiar de sesión');
  const prog = resolver(h.programa);
  if (!prog) throw new ErrorUsuario(412, 'Primero hay que instalarla. En la sección Cuentas está el comando.');
  const e = { estado: 'esperando', inicio: Date.now(), texto: '', enlace: null, mensaje: '' };
  inicios.set(id, e);
  try { e.hijo = lanzar(prog, h.entrar, { env: h.env ? h.env() : process.env, stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (err) { Object.assign(e, { estado: 'fallo', fin: Date.now(), mensaje: err.message }); return vista(e); }
  const lee = (d) => {
    e.texto = (e.texto + d).slice(-20000);
    if (!h.sitio) return;
    // El enlace puede llegar en pedazos: se vuelve a leer mientras siga creciendo.
    const url = enlaceOficial(e.texto, h.sitio);
    if (url && (!e.enlace || url.startsWith(e.enlace))) e.enlace = url;
  };
  e.hijo.stdout.on('data', lee);
  e.hijo.stderr.on('data', lee);
  e.hijo.stdin.on('error', () => {}); // se deja abierta: el programa espera a que termines en el navegador
  const reloj = setTimeout(() => { e.vencio = true; matarArbol(e.hijo); }, MAXIMO);
  e.hijo.on('error', (err) => { e.mensaje ||= err.message; });
  e.hijo.on('close', async (codigo) => {
    clearTimeout(reloj);
    e.fin = Date.now();
    if (e.cancelado) e.estado = 'cancelado';
    else if (e.vencio) Object.assign(e, { estado: 'vencido', mensaje: 'Pasaron 10 minutos sin que terminaras en el navegador.' });
    else {
      // No basta con que el programa termine: se comprueba que de verdad haya sesión.
      const s = await sesionDe(id).catch(() => ({ sesion: null }));
      if (s.sesion) e.estado = 'listo';
      else {
        const ultima = sinColores(e.texto).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).at(-1) || '';
        Object.assign(e, { estado: 'fallo', mensaje: codigo === 0 ? 'El programa terminó, pero no encontré la sesión.' : ultima.slice(0, 300) || `El programa terminó con el código ${codigo}.` });
      }
    }
    delete e.hijo;
    alCambiar(id);
  });
  return vista(e);
}

/** El servidor se está cerrando: no se deja ningún inicio de sesión esperando solo. */
export function cerrarTodo() { for (const e of inicios.values()) if (e.estado === 'esperando' && e.hijo) matarYa(e.hijo); }

export async function cancelar(id) {
  herramienta(id);
  const e = inicios.get(id);
  if (!e || e.estado !== 'esperando' || !e.hijo) return { cancelado: false };
  e.cancelado = true;
  return { cancelado: await matarArbol(e.hijo) };
}

export async function cerrar(id) {
  const h = herramienta(id);
  revisarOcupado(id, 'cerrar la sesión');
  if (inicios.get(id)?.estado === 'esperando') await cancelar(id);
  if (!resolver(h.programa)) throw new ErrorUsuario(412, 'Esa herramienta no está instalada.');
  await correr(h.programa, h.salir, { ms: 30000, env: h.env ? h.env() : process.env });
  inicios.delete(id);
  // Solo se dice que se cerró si se comprueba.
  const s = await sesionDe(id);
  if (s.sesion !== false) throw new ErrorUsuario(500, 'No pude comprobar que la sesión se cerró. Revisa en la terminal.');
  return { id, ...s };
}
