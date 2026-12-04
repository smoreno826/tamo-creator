// Ventana de producción. Cuando Claude trabaja, la app se enfoca en una sola cosa: en qué va, cuánto falta
// (estimado) y qué está haciendo. Mientras trabaja no se puede cerrar ni crear otra cosa; «Detener» siempre está a la mano.
// Al terminar, lleva a revisar el video. Si Claude propone generaciones con IA, se aprueban aquí mismo.

import { esc, api, avisar, ir, app, detenerProduccion, duracion } from '../main.js';
import { minutosRestantes, estimarMinutos } from '../lib/estimador.js';
import { ACCESOS, ESTILOS, PLATAFORMAS, ESFUERZOS } from '../data/opciones.js';
import { muestraDe } from '../data/estilos.js';
import { muestrasEnMarcha } from './muestras.js';
import { montarIA } from './ia.js';

// Mismo orden que FASES en server/agente.mjs.
const FASES = ['preparar', 'leer', 'proponer', 'construir', 'revisar', 'render', 'exportar'];
const AVANCE_FASE = { preparar: 0.02, leer: 0.08, proponer: 0.18, construir: 0.25, revisar: 0.7, render: 0.84, exportar: 0.93 };
// Mientras Claude no arma su lista, estos pasos se deducen de lo que hace.
const GENERICOS = [
  { fases: ['preparar', 'leer'], texto: 'Leer el encargo', activo: 'Leyendo el encargo' },
  { fases: ['proponer', 'construir'], texto: 'Construir las escenas', activo: 'Construyendo las escenas' },
  { fases: ['revisar'], texto: 'Revisar los cuadros', activo: 'Revisando los cuadros' },
  { fases: ['render', 'exportar'], texto: 'Renderizar y exportar', activo: 'Renderizando el video' },
];
const TITULO = {
  preparando: 'Preparando todo…', trabajando: 'Claude está trabajando', deteniendo: 'Deteniendo a Claude…',
  terminada: 'Claude terminó su turno', detenida: 'Producción detenida', fallo: 'Claude no pudo terminar', interrumpida: 'La producción se interrumpió',
};
const NOTA = {
  viva: 'Puedes cerrar esta ventana del navegador: Claude seguirá trabajando y, al volver, verás su avance. Para que deje de usar tu cuenta, presiona «Detener».',
  terminada: 'Lo que hizo está en la carpeta del proyecto.',
  detenida: 'Claude ya no está usando tu cuenta. Lo que alcanzó a hacer sigue en la carpeta del proyecto.',
  interrumpida: 'La app se cerró mientras Claude trabajaba. Lo que alcanzó a hacer sigue en la carpeta del proyecto.',
  fallo: 'Lo que alcanzó a hacer sigue en la carpeta del proyecto.',
};
const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** ¿Este turno es el storyboard con IA (y no la producción del video)? */
const esStoryboard = (x) => /^STORYBOARD/i.test(x?.archivo || '');

let raiz = null;
let abierto = false, id = null, e = null, desde = 0, clave = null, claveViva = null, fallas = 0, sinConexion = false;
let reloj = null, segundero = null, proyecto = null, videos = [], ia = null, ocupado = false, firmaPasos = '', firmaFinal = '', antesDeAbrir = null;
let estadosPrevios = [];

const $ = (s) => raiz.querySelector(s);
const avisarCambio = () => window.dispatchEvent(new CustomEvent('tamo:produccion', { detail: { id, estado: e?.estado || null, abierto } }));
const fondo = () => [document.getElementById('nav'), document.getElementById('contenido'), document.getElementById('en-vivo'), document.querySelector('.skip')].filter(Boolean);

/** ¿Está abierta la ventana? (la usa la navegación para no repintar debajo sin necesidad) */
export const focoAbierto = () => abierto;

/** Avance de 0 a 1: su lista de pasos y, si va más adelantado de lo que marca, lo que está haciendo. */
export function avance(x) {
  if (!x) return 0;
  if (x.estado === 'terminada') return 1;
  const porFase = FASES[x.faseMax] === 'construir' ? Math.min(0.62, 0.25 + (x.escritos || 0) * 0.035) : AVANCE_FASE[FASES[x.faseMax]] ?? 0.02;
  if (!x.pasos?.length) return Math.min(0.95, porFase);
  const hechos = x.pasos.filter((p) => p.estado === 'completed').length;
  const enCurso = x.pasos.some((p) => p.estado === 'in_progress') ? 0.5 : 0;
  return Math.min(0.97, Math.max(0.02, (hechos + enCurso) / x.pasos.length, Math.min(0.85, porFase)));
}

const minutos = (m) => Math.max(1, Math.round(m));
function textoFalta(x, p) {
  const r = minutosRestantes(x.estimado, x.inicio, p);
  if (!r) return 'Calculando cuánto falta…';
  if (r[1] < 1.5) return 'Casi termina';
  const [a, b] = [minutos(r[0]), minutos(r[1])];
  return a === b ? `Falta ≈ ${a} min` : `Faltan unos ${a}–${b} min`;
}

function htmlPasos(x) {
  const lista = x.pasos?.length ? x.pasos : null;
  const viva = x.viva;
  let filas;
  if (lista) {
    filas = lista.map((p) => ({ estado: x.estado === 'terminada' ? 'completed' : p.estado, texto: p.estado === 'in_progress' && viva ? p.activo || p.texto : p.texto }));
  } else {
    const actual = GENERICOS.findIndex((g) => g.fases.includes(x.fase || 'preparar'));
    const maximo = Math.max(actual, GENERICOS.findIndex((g) => g.fases.includes(FASES[x.faseMax])));
    filas = GENERICOS.map((g, i) => {
      const estado = x.estado === 'terminada' || i < maximo ? 'completed' : i === actual && viva ? 'in_progress' : 'pending';
      return { estado, texto: estado === 'in_progress' ? g.activo : g.texto };
    });
  }
  const icono = { completed: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>', in_progress: '<i class="giro" aria-hidden="true"></i>', pending: '<i aria-hidden="true"></i>' };
  const leer = { completed: 'Hecho', in_progress: 'En curso', pending: 'Pendiente' };
  return {
    titulo: lista ? 'Su lista de pasos' : 'Pasos aproximados',
    nota: lista ? '' : 'Claude todavía no arma su lista: estos pasos se deducen de lo que va haciendo.',
    estados: filas.map((f) => f.estado),
    html: filas.map((f) => `<li class="tarea tarea--${f.estado}"><span class="tarea__icono">${icono[f.estado] || icono.pending}</span><span><span class="visualmente-oculto">${leer[f.estado] || ''}: </span>${esc(f.texto)}</span></li>`).join(''),
  };
}

function esqueleto() {
  const est = ESTILOS.find((x) => x.id === proyecto?.estilo);
  const m = est ? muestraDe(est.id) : null;
  raiz.innerHTML = `
  <div class="foco__velo" aria-hidden="true"></div>
  <section class="foco__caja" role="dialog" aria-modal="true" aria-labelledby="foco-titulo" tabindex="-1">
    <header class="foco__cab">
      <div class="foco__cab-texto">
        <p class="sobre mono" id="foco-sobre">Producción</p>
        <h2 id="foco-titulo" role="status">Preparando todo…</h2>
        <p class="foco__meta mono" id="foco-meta"></p>
      </div>
      ${m ? `<figure class="foco__estilo"><video muted loop playsinline preload="metadata" poster="${m.portada}" src="${m.video}" aria-hidden="true"></video><figcaption class="mono">Estilo · ${esc(est.titulo)}</figcaption></figure>` : ''}
    </header>

    <div class="foco__barra" id="foco-barra" role="progressbar" aria-label="Avance estimado" aria-valuemin="0" aria-valuemax="100"><i id="foco-relleno"></i></div>
    <div class="foco__datos mono"><b id="foco-pct">0 %</b><span id="foco-falta"></span><span id="foco-tiempo"></span></div>

    <div class="foco__lista">
      <p class="foco__etiqueta mono" id="foco-lista-titulo">Pasos</p>
      <ol class="foco__pasos" id="foco-pasos"></ol>
      <p class="tenue foco__nota-lista" id="foco-lista-nota"></p>
      <p class="foco__ahora mono" id="foco-ahora" aria-live="off"></p>
    </div>

    <div id="foco-final"></div>
    <section class="ia" id="foco-ia" aria-label="Generaciones con IA" hidden></section>
    <div class="foco__responder" id="foco-responder" hidden>
      <label class="campo"><span>¿Claude te preguntó algo? Respóndele aquí</span><textarea id="foco-texto" rows="3" maxlength="12000" placeholder="Contesta su pregunta o pídele que continúe."></textarea></label>
      <div class="fila"><button class="btn" id="foco-enviar">Enviar respuesta</button><span class="tenue">Continúa la misma conversación y usa tu cuenta de Claude.</span></div>
    </div>
    <details class="plegable foco__bitacora"><summary>Ver todo lo que hace Claude</summary><div class="bitacora" id="foco-log" role="log" aria-live="off" aria-label="Lo que va haciendo Claude" tabindex="0"></div></details>

    <footer class="foco__pie">
      <p class="tenue" id="foco-nota"></p>
      <div class="fila" id="foco-botones"></div>
    </footer>
  </section>`;
  const v = raiz.querySelector('.foco__estilo video');
  if (v && muestrasEnMarcha()) v.play().catch(() => { /* sin reproducción automática: se queda la portada */ });
}

function pintar() {
  if (!abierto) return;
  const x = e;
  if (!x) {
    $('#foco-titulo').textContent = sinConexion ? 'Se perdió la conexión con la app' : 'Todavía no hay producciones en este proyecto';
    $('#foco-nota').textContent = sinConexion ? 'Vuelve a abrir la app para comprobar si Claude sigue trabajando.' : '';
    $('#foco-botones').innerHTML = '<button class="btn btn--linea" data-foco="cerrar">Cerrar</button>';
    $('#foco-botones').dataset.firma = '';
    raiz.dataset.estado = 'vacio';
    raiz.classList.remove('foco--bloqueado');
    return;
  }
  const viva = x.viva && !sinConexion;
  raiz.dataset.estado = sinConexion ? 'problema' : x.estado;
  raiz.classList.toggle('foco--bloqueado', viva);

  const nuevo = videos.filter((v) => v.t >= x.inicio - 2000).at(-1);
  const storyboard = esStoryboard(x);
  const titulo = sinConexion ? 'No puedo comprobar si Claude sigue trabajando'
    : x.estado === 'terminada' && storyboard ? 'Tu storyboard está listo'
    : x.estado === 'terminada' && nuevo && !storyboard ? 'Tu video está listo' : TITULO[x.estado] || 'Producción';
  if ($('#foco-titulo').textContent !== titulo) $('#foco-titulo').textContent = titulo;
  const correccion = /^CORRECCIONES-/i.test(x.archivo || '');
  $('#foco-sobre').textContent = `${correccion ? 'Correcciones' : storyboard ? 'Storyboard con IA' : x.turno > 1 ? 'Producción · continúa' : 'Producción'}${x.nombre ? ` · «${x.nombre}»` : ''}`;
  const acceso = ACCESOS.find((a) => a.id === x.acceso) || ACCESOS[0];
  const modelo = PLATAFORMAS.claude.modelos.find((m) => m.id === x.modelo)?.titulo || x.modelo || '';
  const esfuerzo = ESFUERZOS.find((f) => f.id === x.esfuerzo)?.titulo.toLowerCase() || x.esfuerzo || '';
  $('#foco-meta').innerHTML = `${esc(modelo)} · esfuerzo ${esc(esfuerzo)} · <span class="${x.acceso === 'completo' ? 'ojo-txt' : ''}">${esc(acceso.titulo.toLowerCase())}</span>`;

  // barra, porcentaje y tiempo
  const p = avance(x);
  $('#foco-relleno').style.transform = `scaleX(${p})`;
  $('#foco-barra').setAttribute('aria-valuenow', String(Math.round(p * 100)));
  $('#foco-barra').classList.toggle('is-vivo', viva);
  $('#foco-pct').textContent = x.estado === 'terminada' ? 'Listo' : `${Math.round(p * 100)} %`;
  $('#foco-falta').textContent = viva ? `${textoFalta(x, p)} · estimado` : '';
  pintarTiempo();

  // pasos
  const pasos = htmlPasos(x);
  if (pasos.html !== firmaPasos) {
    firmaPasos = pasos.html;
    $('#foco-pasos').innerHTML = pasos.html;
    $('#foco-lista-titulo').textContent = pasos.titulo;
    $('#foco-lista-nota').textContent = pasos.nota;
    // Solo se anima la palomita del paso que se acaba de completar (si Claude rehízo su lista, no se anima nada).
    if (estadosPrevios.length === pasos.estados.length) {
      $('#foco-pasos').querySelectorAll('.tarea').forEach((li, i) => {
        if (pasos.estados[i] === 'completed' && estadosPrevios[i] !== 'completed') li.classList.add('tarea--recien');
      });
    }
    estadosPrevios = pasos.estados;
  }
  $('#foco-ahora').textContent = viva && x.ahora ? `Ahora · ${x.ahora}` : '';

  // bitácora
  if (x.lineas.length) {
    const log = $('#foco-log');
    const abajo = log.scrollHeight - log.scrollTop - log.clientHeight < 60; // si subiste a leer, no te mueve
    log.insertAdjacentHTML('beforeend', x.lineas.map((l) => `<p class="log log--${esc(l.tipo)}">${esc(l.texto)}</p>`).join(''));
    desde = x.siguiente;
    if (abajo) log.scrollTop = log.scrollHeight;
  }

  // al terminar: resultado, lo bloqueado y el video
  const final = viva ? '' : `
    ${x.estado !== 'terminada' && x.resultado ? `<p class="alerta">${esc(x.resultado)}</p>` : x.resultado ? `<div class="foco__resultado"><p class="foco__etiqueta mono">Lo que dice Claude</p><p>${esc(x.resultado)}</p></div>` : ''}
    ${x.bloqueados.length ? `<details class="plegable"><summary>${x.bloqueados.length === 1 ? 'Se bloqueó 1 acción que Claude no tenía permitida' : `Se bloquearon ${x.bloqueados.length} acciones que Claude no tenía permitidas`}</summary><ul class="bloqueados">${x.bloqueados.map((b) => `<li><code>${esc(b)}</code></li>`).join('')}</ul></details>` : ''}
    ${storyboard ? '' : nuevo ? `<p class="foco__video">Nueva versión: <b class="mono">${esc(nuevo.nombre)}</b></p>` : x.estado === 'terminada' && !videos.length ? '<p class="tenue">Todavía no hay ningún video en <code>exports/</code>.</p>' : ''}`;
  if (final !== firmaFinal) { firmaFinal = final; $('#foco-final').innerHTML = final; }

  $('#foco-responder').hidden = !x.puedeResponder || viva || sinConexion;
  $('#foco-nota').textContent = sinConexion ? 'Se perdió la conexión con la app. Vuelve a abrirla para comprobarlo.' : viva ? NOTA.viva
    : storyboard && x.estado === 'terminada' ? 'Ya está en las escenas del Preview: revísalo y corrige lo que quieras. Todavía no se produce nada.' : NOTA[x.estado] || '';
  const botones = viva
    ? `<button class="btn btn--linea btn--detener" data-foco="detener" ${x.estado === 'deteniendo' || ocupado ? 'disabled' : ''}>${x.estado === 'deteniendo' ? 'Deteniendo…' : 'Detener'}</button>`
    : storyboard ? '<button class="btn" data-foco="storyboard">Ver el storyboard</button><button class="btn btn--linea" data-foco="cerrar">Cerrar</button>'
    : `${videos.length ? `<button class="btn" data-foco="revisar">${nuevo ? 'Revisar el video' : 'Ir a revisión'}</button>` : ''}<button class="btn btn--linea" data-foco="cerrar">Cerrar</button>`;
  if ($('#foco-botones').dataset.firma !== botones) { $('#foco-botones').dataset.firma = botones; $('#foco-botones').innerHTML = botones; }
}

function pintarTiempo() {
  if (!abierto || !e) return;
  const t = $('#foco-tiempo');
  if (t) t.textContent = `${e.viva ? 'Lleva' : 'Duró'} ${duracion((e.termino || Date.now()) - e.inicio)}`;
}

async function sondear() {
  clearTimeout(reloj);
  if (!abierto || !id) return;
  const pedido = id;
  try {
    const r = await api(`/api/ejecucion?proyecto=${encodeURIComponent(id)}&desde=${desde}`);
    if (!abierto || pedido !== id) return;
    fallas = 0; sinConexion = false;
    const x = r.proyecto;
    const nueva = x?.clave || null;
    if (nueva !== clave) { // otra producción (o la respuesta a Claude): la bitácora se vuelve a leer completa
      clave = nueva; desde = 0; firmaPasos = ''; firmaFinal = ''; estadosPrevios = []; $('#foco-log').innerHTML = '';
      return sondear();
    }
    // Si la que seguíamos no llegó a empezar (faltaba algo), no hay nada que mostrar: se cierra sola.
    if (claveViva && !r.activa && nueva !== claveViva) { claveViva = null; return cerrarFoco(true); }
    const antes = e;
    e = x;
    if (x?.viva) claveViva = x.clave;
    if (antes?.viva && !x?.viva) await alTerminar();
    if (antes?.estado !== x?.estado) avisarCambio();
    pintar();
  } catch {
    if (++fallas >= 3 && e?.viva) { sinConexion = true; pintar(); } // sin respuesta no se afirma que sigue ni que paró
  }
  if (abierto) reloj = setTimeout(sondear, e?.viva ? 1200 : 4000);
}

async function alTerminar() {
  try { videos = (await api(`/api/proyectos/${id}`)).videos || []; } catch { /* se puede revisar después */ }
  ia?.refrescar(); // ya se le puede avisar a Claude, si había generaciones esperando
}

/** Abre la ventana para un proyecto. Si ya está abierta con otro, cambia (solo puede haber una producción viva). */
let abriendo = null;
export async function abrirFoco(nuevoId) {
  if (!nuevoId || (abierto && id === nuevoId) || abriendo === nuevoId) return;
  abriendo = nuevoId; // la vigilancia puede pedirlo otra vez mientras carga: se abre una sola
  let datos = null;
  try { datos = await api(`/api/proyectos/${nuevoId}`); } catch { /* se muestra sin el estilo */ }
  if (abriendo !== nuevoId) return;
  abriendo = null;
  raiz ||= document.getElementById('foco');
  if (abierto) desmontarContenido();
  id = nuevoId; e = null; desde = 0; clave = null; claveViva = null; fallas = 0; sinConexion = false; firmaPasos = ''; firmaFinal = ''; estadosPrevios = [];
  proyecto = datos; videos = datos?.videos || [];
  if (!abierto) {
    antesDeAbrir = document.activeElement;
    abierto = true;
    fondo().forEach((n) => { n.inert = true; });
    document.documentElement.classList.add('con-foco');
    raiz.hidden = false;
    requestAnimationFrame(() => raiz.classList.add('is-on'));
  }
  esqueleto();
  raiz.querySelector('.foco__caja').focus({ preventScroll: true });
  ia = montarIA($('#foco-ia'), {
    id,
    estado: () => ({ puedeResponder: Boolean(e?.puedeResponder), activa: Boolean(app.activa) }),
    alContinuar: async () => {
      await api('/api/responder', { id, generaciones: true, confirmado: true, estimado: proyecto ? estimarMinutos(proyecto, 'continuar') : null });
      await sondear();
    },
  });
  segundero = setInterval(pintarTiempo, 1000);
  avisarCambio();
  await sondear();
}

function desmontarContenido() {
  clearTimeout(reloj); clearInterval(segundero);
  ia?.desmontar(); ia = null;
  raiz.querySelector('.foco__estilo video')?.pause();
}

/** Cierra la ventana. Mientras Claude trabaja no se puede (salvo que la producción no haya llegado a empezar). */
export function cerrarFoco(forzar = false) {
  if (!abierto || (!forzar && e?.viva && !sinConexion)) return false;
  desmontarContenido();
  abierto = false;
  fondo().forEach((n) => { n.inert = false; });
  document.documentElement.classList.remove('con-foco');
  raiz.classList.remove('is-on');
  const quitar = () => { if (!abierto) { raiz.hidden = true; raiz.innerHTML = ''; } };
  if (reducido()) quitar(); else setTimeout(quitar, 320);
  if (antesDeAbrir?.isConnected) antesDeAbrir.focus({ preventScroll: true });
  avisarCambio();
  return true;
}

/** Lo llama la vigilancia general: si hay una producción viva, la ventana se abre sola (también al volver a la app). */
export function revisarFoco(activa) {
  if (activa && (!abierto || id !== activa.id)) abrirFoco(activa.id);
}

/* ── botones ── */
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest?.('#foco [data-foco], #foco #foco-enviar');
  if (!b || ocupado) return;
  if (b.dataset.foco === 'cerrar') return cerrarFoco();
  if (b.dataset.foco === 'storyboard') {
    // Si el Preview de ese proyecto ya está detrás, solo se cierra: ahí ya se cargó lo que escribió la IA.
    const ahi = app.proyecto.id === id && location.hash.startsWith('#/storyboard');
    try { if (app.proyecto.id !== id) await app.abrir(id); } catch (err) { return avisar(err.message, true); }
    cerrarFoco(); if (!ahi) ir('storyboard');
    return;
  }
  if (b.dataset.foco === 'revisar') {
    try { if (app.proyecto.id !== id) await app.abrir(id); } catch (err) { return avisar(err.message, true); }
    cerrarFoco(); return ir('revision');
  }
  if (b.dataset.foco === 'detener') {
    ocupado = true; b.disabled = true; b.textContent = 'Deteniendo…';
    try { await detenerProduccion(); } finally { ocupado = false; await sondear(); }
    return;
  }
  if (b.id === 'foco-enviar') {
    const texto = $('#foco-texto').value.trim();
    if (!texto) return avisar('Escribe tu respuesta primero.', true);
    ocupado = true; b.disabled = true; b.textContent = 'Enviando…';
    try {
      await api('/api/responder', { id, texto, confirmado: true, estimado: proyecto ? estimarMinutos(proyecto, 'respuesta') : null });
      $('#foco-texto').value = '';
    } catch (err) { avisar(err.message, true, 12000); }
    ocupado = false; if (b.isConnected) { b.disabled = false; b.textContent = 'Enviar respuesta'; }
    await sondear();
  }
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && abierto) cerrarFoco(); });
