import './styles.css';
import { PROYECTO_NUEVO } from './data/opciones.js';
import * as inicio from './views/inicio.js';
import * as asistente from './views/asistente.js';
import * as storyboard from './views/storyboard.js';
import * as revision from './views/revision.js';
import * as conexiones from './views/conexiones.js';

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
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); avisar('Copiado al portapapeles.'); }
  catch { avisar('No se pudo copiar: selecciona el texto y cópialo a mano.', true); }
}
const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento: la app sigue */ } };
const leerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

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
  nuevo() { this.proyecto = PROYECTO_NUEVO(); this.paso = 0; this.guardarBorrador(); },
  async cargarConexiones(forzar) {
    try { this.conexiones = await api(`/api/estado${forzar ? '?forzar' : ''}`); } catch { this.conexiones = { error: true, herramientas: {} }; }
    pintarNav(); return this.conexiones;
  },
  async cargarParametros() {
    try { this.parametros = await api('/api/parametros'); } catch { this.parametros = { grupos: [], esEjemplo: true }; }
    return this.parametros;
  },
  /** Guarda el proyecto y sus documentos en proyectos/<id>/ */
  async guardar(archivos = {}, imagenes = {}) {
    const p = { ...this.proyecto };
    if (!p.id) { const { slug } = await import('./lib/brief.js'); p.id = `${slug(p.nombre)}-${Date.now().toString(36).slice(-4)}`; this.proyecto.id = p.id; }
    const r = await api(`/api/proyectos/${p.id}`, { proyecto: p, archivos, imagenes });
    this.proyecto.carpeta = r.carpeta; this.guardarBorrador();
    return r;
  },
  async abrir(id) {
    const p = await api(`/api/proyectos/${id}`);
    this.proyecto = { ...PROYECTO_NUEVO(), ...p };
    this.guardarBorrador();
  },
};

/* ── producción en curso: se ve y se puede detener desde cualquier pantalla ── */
export const duracion = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), dos = (n) => String(n).padStart(2, '0');
  return `${h ? `${h}:` : ''}${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
};
export async function detenerProduccion() {
  try { const r = await api('/api/detener', {}); avisar(r.habia ? 'Claude se detuvo y ya no está usando tu cuenta.' : 'No había ninguna producción en curso.'); }
  catch (e) { avisar(e.message, true, 30000); }
  await vigilar();
}
let firmaActiva = ''; // '' = sin producción; null = hay que volver a dibujar la barra, pase lo que pase
/** Actualiza la barra con la producción que reporta el servidor. */
export function revisarProduccion(activa) {
  app.activa = activa;
  const barra = document.getElementById('en-vivo');
  const firma = activa ? `${activa.clave}|${activa.estado}` : '';
  if (firma !== firmaActiva) {
    firmaActiva = firma;
    barra.className = 'en-vivo';
    barra.hidden = !activa;
    barra.innerHTML = !activa ? '' : `
      <i aria-hidden="true"></i>
      <p role="status"><b>${{ preparando: 'Preparando todo', deteniendo: 'Deteniendo a Claude' }[activa.estado] || 'Claude está trabajando'}</b>${activa.nombre ? ` en «${esc(activa.nombre)}»` : ''}</p>
      <span class="mono" id="en-vivo-tiempo" aria-hidden="true"></span>
      <button class="btn btn--mini btn--linea" data-vivo="ver">Ver avance</button>
      <button class="btn btn--mini" data-vivo="detener" ${activa.estado === 'deteniendo' ? 'disabled' : ''}>Detener</button>`;
  }
  const t = document.getElementById('en-vivo-tiempo');
  if (t && activa) t.textContent = duracion(Date.now() - activa.inicio);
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
  if (firmaActiva === texto) return;
  firmaActiva = texto;
  app.activa = null;
  const barra = document.getElementById('en-vivo');
  barra.className = 'en-vivo en-vivo--problema';
  barra.hidden = false;
  barra.innerHTML = `<i aria-hidden="true"></i><p role="alert">${esc(texto)}</p>`;
}
document.getElementById('en-vivo').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-vivo]'); if (!b) return;
  if (b.dataset.vivo === 'detener') { b.disabled = true; b.textContent = 'Deteniendo…'; firmaActiva = null; return detenerProduccion(); }
  try { if (app.activa && app.activa.id !== app.proyecto.id) await app.abrir(app.activa.id); ir('storyboard'); } catch (e) { avisar(e.message, true); }
});
// Cerrar la ventana no detiene a Claude: el navegador pide confirmación para que no pase sin darte cuenta.
window.addEventListener('beforeunload', (ev) => { if (app.activa) { ev.preventDefault(); ev.returnValue = ''; } });

/* ── navegación ── */
const VISTAS = {
  inicio: { vista: inicio, titulo: 'Inicio' },
  nuevo: { vista: asistente, titulo: 'Crear' },
  storyboard: { vista: storyboard, titulo: 'Preview' },
  revision: { vista: revision, titulo: 'Revisión' },
  conexiones: { vista: conexiones, titulo: 'Conexiones' },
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
      ${Object.entries(VISTAS).map(([k, v]) => `<a class="nav__link ${k === actual ? 'is-here' : ''}" href="#/${k}" ${k === actual ? 'aria-current="page"' : ''}>${v.titulo}</a>`).join('')}
    </nav>
    <a class="nav__estado" href="#/conexiones" aria-label="Estado de las conexiones">
      ${app.conexiones ? punto(h.claude?.ok, h.claude?.sesion, 'Claude') + punto(h.codex?.ok, null, 'Codex') + punto(h.higgsfield?.ok, h.higgsfield?.sesion, 'Higgsfield') : '<span class="pill">Revisando…</span>'}
    </a>`;
}

let desmontar = null;
function pintar() {
  const clave = (location.hash.replace('#/', '') || 'inicio').split('?')[0];
  const { vista } = VISTAS[clave] || VISTAS.inicio;
  if (typeof desmontar === 'function') desmontar();
  const el = document.getElementById('contenido');
  el.innerHTML = vista.render(app);
  desmontar = vista.montar?.(el, app) || null;
  pintarNav();
  window.scrollTo(0, 0);
}
export const repintar = pintar;

window.addEventListener('hashchange', pintar);
pintar();
vigilar();
setInterval(vigilar, 3000);
app.cargarConexiones();
app.cargarParametros();
