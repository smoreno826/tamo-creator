// Panel para poner a trabajar a Claude: producir el video (desde el preview) o mandar las correcciones (desde la revisión).
// Antes de gastar muestra qué podrá hacer Claude y pide confirmación; al lanzar se abre la ventana de producción,
// que muestra el avance. La terminal queda como alternativa (y es el camino con Codex).

import { esc, api, avisar, copiar, ir, duracion, quitarAviso } from '../main.js';
import { PLATAFORMAS, ESFUERZOS, ACCESOS } from '../data/opciones.js';
import { comando } from '../lib/brief.js';
import { estimarMinutos } from '../lib/estimador.js';
import { htmlEntrar, montarEntrar } from './sesion.js';
import { abrirFoco } from './foco.js';
import { hayPendientesIA } from './ia.js';

const MODO = {
  producir: { boton: 'Producir ahora', otra: 'Producir otra vez desde cero', enCamino: 'Preparando…', turno: 'produccion' },
  corregir: { boton: 'Mandar correcciones a Claude', otra: 'Mandar correcciones a Claude', enCamino: 'Mandando…', turno: 'correccion' },
};
const TERMINO = { terminada: 'terminó', detenida: 'se detuvo', fallo: 'no pudo terminar', interrumpida: 'se interrumpió' };

const comandos = (p, archivo) => `
  <div class="cmd"><code id="pr-carpeta">${esc(p.carpeta ? `cd "${p.carpeta}"` : 'Guarda el storyboard para crear la carpeta')}</code><button class="btn btn--mini btn--linea" data-copiar-de="pr-carpeta">Copiar</button></div>
  <div class="cmd"><code id="pr-comando">${esc(comando(p, archivo))}</code><button class="btn btn--mini btn--linea" data-copiar-de="pr-comando">Copiar</button></div>
  ${p.acceso === 'completo' && p.plataforma === 'claude' ? '<p class="tenue">Con acceso completo, la primera vez Claude Code te pide en la terminal aceptar el modo sin permisos.</p>' : ''}`;

export function htmlProduccion(app, { archivo = 'PROMPT.md', modo = 'producir' } = {}) {
  const p = app.proyecto, plat = PLATAFORMAS[p.plataforma], claude = p.plataforma === 'claude';
  const acceso = ACCESOS.find((a) => a.id === p.acceso) || ACCESOS[0], completo = acceso.id === 'completo';
  const t = estimarMinutos(p, MODO[modo].turno);
  // El comando de la terminal lee el documento de correcciones: tiene que existir antes de copiarlo.
  const antes = modo === 'corregir' ? '<p class="ojo">Antes de copiar los comandos, guarda las correcciones con el botón de arriba: así el documento ya existe en la carpeta.</p>' : '';
  return `
  <div class="lanzar" data-modo="${modo}">
    <p class="lanzar__uso">Se usará <b>${esc(plat.titulo)}</b> con <b>${esc(plat.modelos.find((m) => m.id === p.modelo)?.titulo)}</b>, esfuerzo <b>${ESFUERZOS.find((e) => e.id === p.esfuerzo)?.titulo.toLowerCase()}</b> y <b class="${completo ? 'ojo-txt' : ''}">${completo ? 'acceso completo' : 'acceso protegido'}</b>. <button class="enlace" id="pr-cambiar">Cambiar</button></p>
    <p class="mono tenue lanzar__tiempo">Tarda unos ${t.min}–${t.max} min · estimado; se afina mientras trabaja</p>
    ${modo === 'producir' ? '<div id="pr-ultima"></div>' : ''}
    ${claude ? `
    <div class="permisos" id="pr-permisos"><p class="tenue">${p.id ? 'Revisando qué podrá hacer Claude…' : 'Guarda el storyboard para revisar qué podrá hacer Claude.'}</p></div>
    <label class="check"><input type="checkbox" id="pr-ok" /> <span>Revisé lo que podrá hacer y entiendo que esto usa <b>mi</b> cuenta de Claude (ver el estimado).</span></label>
    ${completo ? '<label class="check check--ojo"><input type="checkbox" id="pr-ok-completo" /> <span>Entiendo que con <b>acceso completo</b> Claude puede cambiar o borrar archivos fuera del proyecto sin preguntarme.</span></label>' : ''}
    <div class="fila"><button class="btn" id="pr-producir" disabled>${MODO[modo].boton}</button><span class="tenue" id="pr-aviso"></span></div>
    <details class="plegable lanzar__terminal"><summary>Prefiero usar mi terminal</summary>
      <p class="tenue">Se abre una conversación con Claude Code: ves lo que hace, respondes sus preguntas y decides cuando te pida permiso. Copia los comandos uno por uno. También usa tu cuenta.</p>
      ${antes}
      <div id="pr-comandos">${comandos(p, archivo)}</div>
    </details>` : `
    <p class="tenue">Con Codex, la app todavía no puede trabajar por ti: abre una terminal y copia los comandos uno por uno. Se abre una conversación con Codex y usa tu cuenta.</p>
    ${antes}
    <div id="pr-comandos">${comandos(p, archivo)}</div>`}
  </div>`;
}

/**
 * `guardar()` deja listos los documentos antes de lanzar (el brief, o las correcciones con sus capturas).
 * `archivo` es el encargo que lee Claude: PROMPT.md o CORRECCIONES-vNN.md.
 */
export function montarProduccion(el, app, { guardar, archivo = 'PROMPT.md', modo = 'producir' }) {
  const p = app.proyecto;
  const $ = (s) => el.querySelector(s);
  const completo = p.acceso === 'completo';
  let montado = true, ocupado = false, listo = null, firmaListo = '', ultima = null;
  let entrar = null; // cajas para iniciar sesión, si falta alguna
  const corte = new AbortController(); // el panel se puede volver a montar en la misma caja: sus escuchas se van con él

  el.addEventListener('click', (ev) => {
    const de = ev.target.closest?.('[data-copiar-de]');
    if (de) { const c = el.querySelector(`#${de.dataset.copiarDe}`); if (c) copiar(c.textContent); }
    if (ev.target.closest?.('#pr-ver')) abrirFoco(p.id);
  }, { signal: corte.signal });
  $('#pr-cambiar').addEventListener('click', () => { app.paso = 5; ir('nuevo'); });

  /* ── antes de producir: qué falta y qué podrá hacer Claude ── */
  async function revisar() {
    const caja = $('#pr-permisos');
    if (!caja || !p.id) return null;
    try { listo = await api(`/api/proyectos/${p.id}/listo`); }
    catch (e) { listo = null; firmaListo = ''; caja.innerHTML = `<p class="alerta">${esc(e.message)}</p>`; pintarBoton(); return null; }
    if (!montado) return null;
    firmaListo = JSON.stringify(listo);
    const puntos = (l) => `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    caja.innerHTML = `
      ${listo.errores.map((x) => `<p class="alerta">${esc(x)}</p>`).join('')}
      ${(listo.faltaSesion || []).map((id) => htmlEntrar(id)).join('')}
      ${listo.avisos.map((x) => `<p class="ojo">${esc(x)}</p>`).join('')}
      <div class="permisos__dos"><div><h4>Claude podrá</h4>${puntos(listo.puede)}</div><div><h4>Quedará bloqueado</h4>${puntos(listo.noPuede)}</div></div>
      <p class="ojo">${esc(listo.ojo)}</p>`;
    entrar?.retomar();
    pintarBoton();
    return listo;
  }
  function pintarBoton() {
    const b = $('#pr-producir'); if (!b) return;
    const activa = app.activa, otra = activa && activa.id !== p.id;
    const confirmado = $('#pr-ok').checked && (!completo || $('#pr-ok-completo')?.checked);
    b.disabled = ocupado || !confirmado || !listo || listo.errores.length > 0 || Boolean(activa);
    if (!ocupado) b.textContent = ultima && modo === 'producir' ? MODO[modo].otra : MODO[modo].boton;
    $('#pr-aviso').textContent = otra ? 'Claude está trabajando en otro proyecto.'
      : listo?.errores.length ? 'Antes hay que resolver lo que está marcado arriba.'
      : ultima?.puedeResponder && modo === 'producir' ? 'Esto empieza otra conversación. Si solo quieres que siga, respóndele en la ventana de producción.' : '';
  }
  $('#pr-ok')?.addEventListener('change', pintarBoton);
  $('#pr-ok-completo')?.addEventListener('change', pintarBoton);

  $('#pr-producir')?.addEventListener('click', async (ev) => {
    if (ocupado) return;
    const b = ev.currentTarget;
    ocupado = true; b.disabled = true; b.textContent = MODO[modo].enCamino;
    try {
      const vista = firmaListo;
      await guardar();
      const l = await revisar();
      if (!l || l.errores.length) return;
      if (firmaListo !== vista) { $('#pr-ok').checked = false; return avisar('Cambió lo que Claude podrá hacer. Revísalo y vuelve a confirmar.', true); }
      await api('/api/ejecutar', {
        id: p.id, archivo, modelo: p.modelo, esfuerzo: p.esfuerzo, confirmado: true,
        acceso: completo ? 'completo' : 'protegido', estimado: estimarMinutos(p, MODO[modo].turno),
      });
      $('#pr-ok').checked = false;
      if ($('#pr-ok-completo')) $('#pr-ok-completo').checked = false;
      quitarAviso(); // un error de un intento anterior ya no aplica
      abrirFoco(p.id); // la ventana de producción toma el control hasta que termine
    } catch (e) { avisar(e.message, true, 12000); }
    finally { ocupado = false; if (montado) pintarBoton(); }
  });

  /* ── la producción anterior de este proyecto, en corto: los detalles están en la ventana de producción ── */
  async function pintarUltima() {
    const caja = $('#pr-ultima');
    if (!p.id || !montado) return;
    let r = null;
    try { r = await api(`/api/ejecucion?proyecto=${encodeURIComponent(p.id)}&desde=1e15`); } catch { return; }
    if (!montado) return;
    ultima = r.proyecto && !r.proyecto.viva ? r.proyecto : null;
    pintarBoton();
    if (!caja) return;
    if (!ultima) { caja.innerHTML = ''; return; }
    const pendientes = await hayPendientesIA(p.id);
    if (!montado) return;
    caja.innerHTML = `
      <div class="ultima ultima--${esc(ultima.estado)}">
        <p><b>${/^CORRECCIONES-/i.test(ultima.archivo || '') ? 'La última ronda de correcciones' : /^STORYBOARD/i.test(ultima.archivo || '') ? 'El storyboard con IA' : 'La última producción'} ${TERMINO[ultima.estado] || 'terminó'}</b>
          <span class="mono tenue">· ${new Date(ultima.inicio).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · duró ${duracion((ultima.termino || ultima.inicio) - ultima.inicio)}</span></p>
        ${pendientes ? '<p class="ojo">Hay generaciones con IA esperando tu decisión.</p>' : ultima.puedeResponder ? '<p class="tenue">Si Claude te preguntó algo, puedes responderle desde la ventana de producción.</p>' : ''}
        <button class="btn btn--mini btn--linea" id="pr-ver">${pendientes ? 'Revisar las generaciones' : 'Ver qué hizo Claude'}</button>
      </div>`;
  }
  const alCambiar = (ev) => { if (montado && (!ev.detail?.id || ev.detail.id === p.id)) { pintarUltima(); pintarBoton(); } };
  window.addEventListener('tamo:produccion', alCambiar);

  // Si falta una sesión, se puede iniciar ahí mismo; al terminar, se vuelve a revisar.
  if ($('#pr-permisos')) entrar = montarEntrar($('#pr-permisos'), { alTerminar: () => { app.cargarConexiones(true); revisar(); } });
  revisar();
  pintarUltima();
  return {
    /** Después de guardar: actualiza la carpeta, el comando y lo que podrá hacer Claude. */
    actualizar() { $('#pr-comandos').innerHTML = comandos(p, archivo); return revisar(); },
    desmontar() { montado = false; corte.abort(); window.removeEventListener('tamo:produccion', alCambiar); entrar?.dejar(); },
  };
}
