import './styles.css';
import { PROYECTO_NUEVO } from './data/opciones.js';
import * as inicio from './views/inicio.js';
import * as asistente from './views/asistente.js';
import * as storyboard from './views/storyboard.js';
import * as revision from './views/revision.js';
import * as conexiones from './views/conexiones.js';
import * as bienvenida from './views/bienvenida.js';
import { revisarFoco, focoAbierto } from './views/foco.js';
import { pendientes, olvidar, olvidarTodo } from './lib/referencias.js';

/* ── utilidades compartidas ── */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function api(ruta, datos) {
  const r = await fetch(ruta, datos ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}
let relojAviso;
export function avisar(texto, malo = false, ms = 4200) {
  const el = document.getElementById('aviso');
  el.textContent = texto; el.className = `aviso is-on${malo ? ' aviso--malo' : ''}`;
  clearTimeout(relojAviso); relojAviso = setTimeout(() => { el.className = 'aviso'; }, ms);
}
/** Quita el aviso que esté a la vista (por ejemplo, un error que ya se resolvió). */
export function quitarAviso() { clearTimeout(relojAviso); document.getElementById('aviso').className = 'aviso'; }
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); avisar('Copiado al portapapeles.'); }
  catch { avisar('No se pudo copiar: selecciona el texto y cópialo a mano.', true); }
}
export const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento: la app sigue */ } };
export const leerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
/** Nivel de acceso con el que empiezan los proyectos nuevos (se elige en la bienvenida; cada proyecto lo puede cambiar). */
export const accesoPreferido = () => (leerLocal('tamo.acceso') === 'completo' ? 'completo' : 'protegido');

/* ── estado ── */
export const app = {
  proyecto: { ...PROYECTO_NUEVO(), ...(leerLocal('tamo.borrador') || {}) },
  paso: 0,
  conexiones: null,
  parametros: null,
  calibracion: Number(leerLocal('tamo.calibracion')) || 1,
  activa: null, // la producción en curso, de cualquier proyecto
  guardarBorrador() { guardarLocal('tamo.borrador', this.proyecto); },
  setCalibracion(v) { this.calibracion = v; guardarLocal('tamo.calibracion', v); },
  nuevo() { this.proyecto = { ...PROYECTO_NUEVO(), acceso: accesoPreferido() }; this.paso = 0; olvidarTodo(); this.guardarBorrador(); },
  async cargarConexiones(forzar) {
    try { this.conexiones = await api(`/api/estado${forzar ? '?forzar' : ''}`); } catch { this.conexiones = { error: true, herramientas: {} }; }
    pintarNav(); return this.conexiones;
  },
  async cargarParametros() {
    try { this.parametros = await api('/api/parametros'); } catch { this.parametros = { grupos: [], esEjemplo: true }; }
    return this.parametros;
  },
  /** Guarda el proyecto y sus documentos en proyectos/<id>/ (con las referencias propias que aún no estén ahí). */
  async guardar(archivos = {}, imagenes = {}) {
    const p = { ...this.proyecto };
    if (!p.id) { const { slug } = await import('./lib/brief.js'); p.id = `${slug(p.nombre)}-${Date.now().toString(36).slice(-4)}`; this.proyecto.id = p.id; }
    const r = await api(`/api/proyectos/${p.id}`, { proyecto: p, archivos, imagenes, referencias: pendientes(p.referenciasPropias) });
    if (Array.isArray(r.referencias)) olvidar(r.referencias); // solo las que el servidor confirma que guardó
    this.proyecto.carpeta = r.carpeta; this.guardarBorrador();
    return r;
  },
  async abrir(id) {
    const p = await api(`/api/proyectos/${id}`);
    this.proyecto = { ...PROYECTO_NUEVO(), ...p };
    this.guardarBorrador();
  },
};

/* ── producción en curso: la ventana de producción toma el control en cualquier pantalla ── */
export const duracion = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), dos = (n) => String(n).padStart(2, '0');
  return `${h ? `${h}:` : ''}${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
};
export async function detenerProduccion() {
  try { const r = await api('/api/detener', {}); avisar(r.habia ? 'Claude se detuvo y ya no está usando tu cuenta.' : 'No había ninguna producción en curso.'); }
  catch (e) { avisar(e.message, true, 30000); }
  await vigilar();
}
let problema = ''; // el aviso de conexión que se está mostrando ('' = ninguno)
/** Recibe la producción en curso que reporta el servidor (o null). Si hay una, se abre la ventana de producción. */
export function revisarProduccion(activa) {
  app.activa = activa;
  if (problema) { problema = ''; const barra = document.getElementById('en-vivo'); barra.hidden = true; barra.innerHTML = ''; }
  revisarFoco(activa);
}
let fallas = 0;
async function vigilar() {
  let r = null;
  try { r = await fetch('/api/ejecucion'); } catch { /* sin conexión */ }
  if (r?.ok) { fallas = 0; return revisarProduccion((await r.json()).activa); }
  if (++fallas < 2) return; // un tropiezo aislado no cuenta
  // Si no se puede comprobar, no se afirma que Claude sigue trabajando ni que ya se detuvo.
  const texto = r?.status === 404
    ? 'TAMO CREATOR se actualizó, pero sigue abierto el programa anterior. Cierra esta ventana y vuelve a abrir la app desde su acceso directo (o reinicia «npm run dev»). No produzcas videos hasta entonces.'
    : 'Se perdió la conexión con la app. Vuelve a abrirla para comprobar si había una producción en curso.';
  if (problema === texto) return;
  problema = texto;
  app.activa = null;
  const barra = document.getElementById('en-vivo');
  barra.className = 'en-vivo en-vivo--problema';
  barra.hidden = false;
  barra.innerHTML = `<i aria-hidden="true"></i><p role="alert">${esc(texto)}</p>`;
}
// Cerrar la ventana no detiene a Claude: el navegador pide confirmación para que no pase sin darte cuenta.
window.addEventListener('beforeunload', (ev) => { if (app.activa) { ev.preventDefault(); ev.returnValue = ''; } });

/* ── navegación ── */
const VISTAS = {
  inicio: { vista: inicio, titulo: 'Inicio' },
  nuevo: { vista: asistente, titulo: 'Crear' },
  storyboard: { vista: storyboard, titulo: 'Preview' },
  revision: { vista: revision, titulo: 'Revisión' },
  conexiones: { vista: conexiones, titulo: 'Cuentas' },
  bienvenida: { vista: bienvenida, titulo: 'Antes de empezar', oculta: true }, // se abre sola la primera vez y desde Inicio
};
export const ir = (ruta) => { if (location.hash === `#/${ruta}`) pintar(); else location.hash = `#/${ruta}`; };

function pintarNav() {
  const actual = (location.hash.replace('#/', '') || 'inicio').split('?')[0];
  const h = app.conexiones?.herramientas || {};
  // Verde = sesión comprobada. Ámbar = instalado, pero sin poder comprobar la sesión.
  const punto = (instalado, sesion, n) => {
    const [clase, titulo] = !instalado ? ['', 'No instalado'] : sesion === true ? ['pill--ok', 'Con sesión iniciada'] : sesion === false ? ['', 'Instalado, sin sesión'] : ['pill--medio', 'Instalado: sesión sin comprobar'];
    return `<span class="pill ${clase}" title="${titulo}"><i></i>${n}</span>`;
  };
  document.getElementById('nav').innerHTML = `
    <a class="nav__brand" href="#/inicio" aria-label="TAMO CREATOR, inicio">
      <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 11h36v6.4H35.2V42h-6.4V17.4H14z"/><rect x="14" y="48" width="36" height="3.3"/></svg>
      <span>TAMO <b>CREATOR</b></span>
    </a>
    <nav class="nav__links" aria-label="Secciones">
      ${Object.entries(VISTAS).filter(([, v]) => !v.oculta).map(([k, v]) => `<a class="nav__link ${k === actual ? 'is-here' : ''}" href="#/${k}" ${k === actual ? 'aria-current="page"' : ''}>${v.titulo}</a>`).join('')}
    </nav>
    <a class="nav__estado" href="#/conexiones" aria-label="Estado de tus cuentas">
      ${app.conexiones ? punto(h.claude?.ok, h.claude?.sesion, 'Claude') + punto(h.codex?.ok, h.codex?.sesion, 'Codex') + punto(h.higgsfield?.ok, h.higgsfield?.sesion, 'Higgsfield') : '<span class="pill">Revisando…</span>'}
    </a>`;
}

/* ── transiciones entre pantallas y entre pasos ── */
let turnoTransicion = 0;
/**
 * Cambia lo que se ve con una transición corta: lo anterior se desvanece y lo nuevo entra desde el lado
 * hacia donde avanzas (`direccion` 1 = adelante, -1 = atrás). Si el navegador no puede, o la ventana de
 * producción está abierta, el cambio es inmediato. El movimiento vive en styles.css (y respeta «reducir movimiento»).
 */
export function transicion(cambio, direccion = 1) {
  if (!document.startViewTransition || focoAbierto()) return cambio();
  const el = document.getElementById('contenido'), turno = ++turnoTransicion;
  document.documentElement.style.setProperty('--vt-dir', String(direccion));
  // Lo que sale y lo que entra llevan nombres distintos: así cada uno se anima donde está, aunque la página estuviera desplazada.
  el.style.viewTransitionName = 'sale';
  const vt = document.startViewTransition(() => { cambio(); el.style.viewTransitionName = 'entra'; });
  vt.ready.catch(() => { /* transición omitida: el cambio ya se hizo */ });
  vt.finished.catch(() => {}).finally(() => { if (turno === turnoTransicion) el.style.viewTransitionName = ''; });
}

let desmontar = null, rutaPintada = null;
function pintar() {
  const pedida = (location.hash.replace('#/', '') || 'inicio').split('?')[0];
  const clave = VISTAS[pedida] ? pedida : 'inicio';
  const cambiar = () => {
    if (typeof desmontar === 'function') desmontar();
    const el = document.getElementById('contenido');
    el.innerHTML = VISTAS[clave].vista.render(app);
    desmontar = VISTAS[clave].vista.montar?.(el, app) || null;
    pintarNav();
    window.scrollTo(0, 0);
  };
  const anterior = rutaPintada;
  rutaPintada = clave;
  if (!anterior || anterior === clave) return cambiar(); // al abrir la app, o si es la misma pantalla, no hay nada que animar
  const orden = Object.keys(VISTAS);
  transicion(cambiar, orden.indexOf(clave) >= orden.indexOf(anterior) ? 1 : -1);
}
export const repintar = pintar;

// La primera vez, antes de crear nada: consejos y advertencias (y de ahí, de vuelta a donde ibas).
if (!leerLocal('tamo.bienvenida')) {
  const ruta = (location.hash.replace('#/', '') || 'inicio').split('?')[0];
  if (!['bienvenida', 'conexiones'].includes(ruta)) history.replaceState(null, '', `#/bienvenida?luego=${encodeURIComponent(VISTAS[ruta] ? ruta : 'inicio')}`);
}
window.addEventListener('hashchange', pintar);
pintar();
vigilar();
setInterval(vigilar, 3000);
app.cargarConexiones();
app.cargarParametros();
