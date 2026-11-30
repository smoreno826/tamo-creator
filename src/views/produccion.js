// Panel para producir el video: iniciar, ver el avance, detener, responder a Claude y aprobar la IA generativa.
// Nada de lo que gasta ocurre sin un clic que lo diga.

import { esc, api, avisar, copiar, ir, detenerProduccion, duracion, revisarProduccion } from '../main.js';
import { PLATAFORMAS, ESFUERZOS } from '../data/opciones.js';
import { comando } from '../lib/brief.js';

const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });
const creditos = (n) => `${numero.format(n)} ${n === 1 ? 'crédito' : 'créditos'}`;
const ESTADO = {
  preparando: 'Preparando todo…', trabajando: 'Claude está trabajando', deteniendo: 'Deteniendo a Claude…',
  terminada: 'Claude terminó su turno', detenida: 'Producción detenida', fallo: 'Claude no pudo terminar', interrumpida: 'La producción se interrumpió',
};
const NOTA = {
  viva: 'Puedes cerrar esta ventana: Claude seguirá trabajando y, al volver, verás su avance. Para que deje de usar tu cuenta, presiona «Detener».',
  detenida: 'Claude ya no está usando tu cuenta. Lo que alcanzó a hacer sigue en la carpeta del proyecto.',
  interrumpida: 'La app se cerró mientras Claude trabajaba. Lo que alcanzó a hacer sigue en la carpeta del proyecto.',
};

const comandos = (p) => `
  <div class="cmd"><code id="pr-carpeta">${esc(p.carpeta ? `cd "${p.carpeta}"` : 'Guarda el storyboard para crear la carpeta')}</code><button class="btn btn--mini btn--linea" data-copiar-de="pr-carpeta">Copiar</button></div>
  <div class="cmd"><code id="pr-comando">${esc(comando(p))}</code><button class="btn btn--mini btn--linea" data-copiar-de="pr-comando">Copiar</button></div>`;

export function htmlProduccion(app) {
  const p = app.proyecto, plat = PLATAFORMAS[p.plataforma];
  return `
  <section class="marcha" id="pr-marcha" aria-label="Avance de la producción" hidden>
    <header class="marcha__cab">
      <p><strong id="pr-estado" role="status"></strong> <span class="mono tenue" id="pr-tiempo"></span></p>
      <button class="btn btn--mini" id="pr-detener" hidden>Detener</button>
    </header>
    <p class="tenue" id="pr-nota"></p>
    <div class="bitacora" id="pr-log" role="log" aria-live="off" aria-label="Lo que va haciendo Claude" tabindex="0"></div>
    <div id="pr-final"></div>
    <div id="pr-responder" hidden>
      <label class="campo"><span>Responderle a Claude</span><textarea id="pr-texto" rows="3" maxlength="12000" placeholder="Contesta su pregunta o pídele que continúe."></textarea></label>
      <div class="fila"><button class="btn" id="pr-enviar">Enviar respuesta</button><span class="tenue">Continúa la misma conversación y usa tu cuenta de Claude.</span></div>
    </div>
  </section>

  <section class="ia" id="pr-ia" aria-label="Generaciones con IA" hidden></section>

  <div id="pr-lanzar">
    <p>Se usará <b>${esc(plat.titulo)}</b> con <b>${esc(plat.modelos.find((m) => m.id === p.modelo)?.titulo)}</b> y esfuerzo <b>${ESFUERZOS.find((e) => e.id === p.esfuerzo)?.titulo.toLowerCase()}</b>. <button class="enlace" id="pr-cambiar">Cambiar</button></p>
    <h3 class="sub">${p.plataforma === 'claude' ? 'Opción A · ' : ''}Desde tu terminal</h3>
    <p class="tenue">Se abre una conversación con ${esc(plat.titulo)}: ves lo que hace, respondes sus preguntas y decides cuando te pida permiso. Copia los comandos uno por uno. También usa tu cuenta.</p>
    <div id="pr-comandos">${comandos(p)}</div>
    ${p.plataforma === 'claude' ? `
    <h3 class="sub">Opción B · Desde aquí</h3>
    <p class="tenue">La app pone a trabajar a Claude con tu sesión y te muestra su avance. Si necesita una decisión tuya, te la preguntará al terminar su turno.</p>
    <div class="permisos" id="pr-permisos"><p class="tenue">Guarda el storyboard para revisar qué podrá hacer Claude.</p></div>
    <label class="check"><input type="checkbox" id="pr-ok" /> <span>Revisé lo que podrá hacer y entiendo que esto usa <b>mi</b> cuenta de Claude (ver el estimado).</span></label>
    <div class="fila"><button class="btn" id="pr-producir" disabled>Producir ahora</button><span class="tenue" id="pr-aviso"></span></div>` : ''}
  </div>`;
}

export function montarProduccion(el, app, { guardar }) {
  const p = app.proyecto;
  const $ = (s) => el.querySelector(s);
  let montado = true, reloj = null, vuelta = 0;
  let clave = null, desde = 0, ultima = null, ocupado = false, fallas = 0;
  let listo = null, firmaListo = '';

  const tarea = async (boton, texto, fn) => { // evita dobles clics mientras algo está en marcha
    if (ocupado) return;
    ocupado = true;
    const antes = boton.textContent; boton.disabled = true; boton.textContent = texto;
    try { await fn(); } catch (e) { avisar(e.message, true, 12000); }
    ocupado = false;
    if (boton.isConnected) { boton.disabled = false; boton.textContent = antes; }
    pintarBoton();
    pintarTotal(); // el botón de aprobar pudo aparecer mientras se consultaba el costo
  };

  el.addEventListener('click', (ev) => {
    const de = ev.target.closest?.('[data-copiar-de]');
    if (de) { const c = $(`#${de.dataset.copiarDe}`); if (c) copiar(c.textContent); }
  });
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
      ${listo.avisos.map((x) => `<p class="ojo">${esc(x)}</p>`).join('')}
      <div class="permisos__dos"><div><h4>Claude podrá</h4>${puntos(listo.puede)}</div><div><h4>Quedará bloqueado</h4>${puntos(listo.noPuede)}</div></div>
      <p class="ojo">${esc(listo.ojo)}</p>`;
    pintarBoton();
    return listo;
  }
  function pintarBoton() {
    const b = $('#pr-producir'); if (!b) return;
    const otra = app.activa && app.activa.id !== p.id;
    b.disabled = ocupado || !$('#pr-ok').checked || !listo || listo.errores.length > 0 || Boolean(app.activa);
    if (!ocupado) b.textContent = ultima ? 'Producir otra vez desde cero' : 'Producir ahora';
    $('#pr-aviso').textContent = otra ? 'Claude está trabajando en otro proyecto.'
      : listo?.errores.length ? 'Antes hay que resolver lo que está marcado arriba.'
      : ultima?.puedeResponder ? 'Esto empieza otra conversación. Si solo quieres que siga, respóndele arriba.' : '';
  }
  $('#pr-ok')?.addEventListener('change', pintarBoton);
  $('#pr-producir')?.addEventListener('click', (ev) => tarea(ev.currentTarget, 'Preparando…', async () => {
    const vista = firmaListo;
    await guardar();
    const l = await revisar();
    if (!l || l.errores.length) return;
    if (firmaListo !== vista) { $('#pr-ok').checked = false; return avisar('Cambió lo que Claude podrá hacer. Revísalo y vuelve a confirmar.', true); }
    $('#pr-ok').checked = false;
    const pedido = api('/api/ejecutar', { id: p.id, archivo: 'PROMPT.md', modelo: p.modelo, esfuerzo: p.esfuerzo, confirmado: true });
    setTimeout(sondear, 300); // muestra "Preparando" y el botón Detener desde el primer momento
    try { await pedido; } finally { await sondear(); }
  }));

  /* ── avance ── */
  $('#pr-detener').addEventListener('click', (ev) => tarea(ev.currentTarget, 'Deteniendo…', async () => { await detenerProduccion(); await sondear(); }));
  $('#pr-enviar').addEventListener('click', (ev) => {
    const texto = $('#pr-texto').value.trim();
    if (!texto) return avisar('Escribe tu respuesta primero.', true);
    tarea(ev.currentTarget, 'Enviando…', async () => {
      await api('/api/responder', { id: p.id, texto, confirmado: true });
      $('#pr-texto').value = '';
      await sondear();
    });
  });

  async function pintarEjecucion(e) {
    const antes = ultima; ultima = e;
    $('#pr-marcha').hidden = !e;
    $('#pr-lanzar').hidden = Boolean(e?.viva);
    if (!e) return pintarBoton();

    $('#pr-marcha').dataset.estado = e.estado;
    if ($('#pr-estado').textContent !== ESTADO[e.estado]) $('#pr-estado').textContent = ESTADO[e.estado];
    $('#pr-tiempo').textContent = duracion((e.termino || Date.now()) - e.inicio);
    $('#pr-nota').textContent = e.viva ? NOTA.viva : NOTA[e.estado] || '';
    $('#pr-detener').hidden = !e.viva;
    $('#pr-responder').hidden = !e.puedeResponder;

    if (e.lineas.length) {
      const log = $('#pr-log');
      const abajo = log.scrollHeight - log.scrollTop - log.clientHeight < 60; // si subiste a leer, no te mueve
      log.insertAdjacentHTML('beforeend', e.lineas.map((l) => `<p class="log log--${esc(l.tipo)}">${esc(l.texto)}</p>`).join(''));
      desde = e.siguiente;
      if (abajo) log.scrollTop = log.scrollHeight;
    }
    if (e.viva) $('#pr-final').innerHTML = '';
    else if (!antes || antes.viva || antes.clave !== e.clave) {
      let videos = [];
      try { videos = (await api(`/api/proyectos/${p.id}`)).videos; } catch { /* se puede revisar después */ }
      if (!montado || ultima !== e) return;
      const repetido = e.lineas.some((l) => l.texto === e.resultado) || [...$('#pr-log').children].at(-1)?.textContent === e.resultado;
      $('#pr-final').innerHTML = `
        ${e.estado !== 'terminada' && e.resultado ? `<p class="alerta">${esc(e.resultado)}</p>` : e.resultado && !repetido ? `<p class="log log--texto">${esc(e.resultado)}</p>` : ''}
        ${e.bloqueados.length ? `<details class="plegable"><summary>${e.bloqueados.length === 1 ? 'Se bloqueó 1 acción que Claude no tenía permitida' : `Se bloquearon ${e.bloqueados.length} acciones que Claude no tenía permitidas`}</summary><ul class="bloqueados">${e.bloqueados.map((b) => `<li><code>${esc(b)}</code></li>`).join('')}</ul></details>` : ''}
        ${videos.length ? `<p>Última versión en la carpeta: <b>${esc(videos.at(-1).nombre)}</b>. <a class="enlace" href="#/revision">Revisarla</a></p>` : '<p class="tenue">Todavía no hay ningún video en <code>exports/</code>.</p>'}`;
    }
    pintarBoton();
  }

  async function sondear() {
    clearTimeout(reloj);
    if (!montado) return;
    if (p.id) {
      try {
        const r = await api(`/api/ejecucion?proyecto=${encodeURIComponent(p.id)}&desde=${desde}`);
        if (!montado) return;
        fallas = 0;
        revisarProduccion(r.activa);
        const nueva = r.proyecto?.clave || null;
        if (nueva !== clave) { // otra producción: la bitácora se vuelve a leer completa
          clave = nueva; desde = 0; ultima = null; $('#pr-log').innerHTML = '';
          return sondear();
        }
        await pintarEjecucion(r.proyecto);
        if (vuelta++ % 2 === 0) await sondearIA();
      } catch {
        // Sin respuesta no se afirma que Claude sigue trabajando. Se vuelve a intentar.
        if (++fallas >= 2 && ultima?.viva) {
          $('#pr-estado').textContent = 'No puedo comprobar si Claude sigue trabajando';
          $('#pr-nota').textContent = 'Se perdió la conexión con la app. Vuelve a abrirla para comprobarlo.';
          $('#pr-detener').hidden = true;
        }
      }
    }
    clearTimeout(reloj);
    if (montado) reloj = setTimeout(sondear, ultima?.viva ? 1500 : 3500);
  }

  /* ── IA generativa: propuesta → costo → aprobación ── */
  let ia = null, firmaIA = '', cot = null, elegidas = new Set();
  const cajaIA = $('#pr-ia');

  async function sondearIA(forzar) {
    const g = await api(`/api/proyectos/${p.id}/generaciones`);
    if (!montado) return;
    if (cot && cot.huella !== g.propuesta?.huella) { cot = null; if (g.propuesta) avisar('La propuesta cambió. Vuelve a consultar el costo.', true); }
    ia = g;
    const firma = JSON.stringify([g, cot?.cotizacion, ultima?.puedeResponder, Boolean(app.activa)]);
    if (firma === firmaIA && !forzar) return;
    firmaIA = firma;
    pintarIA();
  }

  const total = () => (cot ? cot.items.filter((i) => elegidas.has(i.id)).reduce((s, i) => s + i.creditos, 0) : 0);
  function pintarTotal() {
    const b = cajaIA.querySelector('#ia-aprobar'); if (!b) return;
    const t = total(), falta = cot.saldo != null && t > cot.saldo;
    b.disabled = ocupado || !elegidas.size || falta;
    b.textContent = elegidas.size ? `Aprobar y gastar ${creditos(t)}` : 'Elige al menos una';
    cajaIA.querySelector('#ia-saldo').textContent = cot.saldo == null ? 'Higgsfield no informó tu saldo.'
      : falta ? `No te alcanza: tienes ${creditos(cot.saldo)}.` : `Tienes ${creditos(cot.saldo)}. Te quedarían ${numero.format(cot.saldo - t)}.`;
  }

  function filaPropuesta(i) {
    const c = cot?.items.find((x) => x.id === i.id);
    const error = c?.error || i.error;
    const detalles = Object.entries(i.parametros || {}).filter(([k]) => k !== 'prompt').map(([k, v]) => `${k}: ${[].concat(v).join(', ')}`).join(' · ');
    return `<li class="gen ${error ? 'gen--error' : ''}">
      ${c && !error ? `<input type="checkbox" data-gen="${esc(i.id)}" aria-label="Aprobar ${esc(i.id)}" ${elegidas.has(i.id) ? 'checked' : ''} />` : '<span></span>'}
      <div><p><b class="mono">${esc(i.id)}</b>${i.escena ? ` · escena ${i.escena}` : ''} · <span class="mono tenue">${esc(i.modelo)}</span></p>
        ${i.descripcion ? `<p>${esc(i.descripcion)}</p>` : ''}
        ${i.parametros?.prompt ? `<details><summary>Ver el prompt</summary><p class="prompt">${esc(i.parametros.prompt)}</p></details>` : ''}
        ${detalles ? `<p class="mono tenue">${esc(detalles)}</p>` : ''}
        ${error ? `<p class="gen__error">${esc(error)}</p>` : ''}</div>
      <strong class="mono">${c && !error ? creditos(c.creditos) : ''}</strong>
    </li>`;
  }

  function pintarIA() {
    const { propuesta, ronda, trabajando, pendiente } = ia;
    cajaIA.hidden = !propuesta && !ronda;
    if (cajaIA.hidden) return;
    // Lo que ya se pagó y sigue en camino se muestra siempre, aunque haya una propuesta o una ronda más nueva.
    const enCamino = ia.porLlegar.filter((x) => propuesta || x.ronda !== ronda.n);
    const previas = enCamino.length ? `<p class="ojo">Todavía faltan por llegar, sin volver a cobrar: ${enCamino.map((x) => `<b>${esc(x.id)}</b> (ronda ${x.ronda})`).join(', ')}.</p>` : '';

    if (propuesta) {
      const validas = propuesta.items.filter((i) => !i.error), archivos = [...new Set(validas.flatMap((i) => i.archivos))];
      cajaIA.innerHTML = `
        <p class="sobre mono">IA generativa · necesita tu aprobación</p>
        <h3>${propuesta.error ? 'La propuesta tiene un problema' : `Se ${propuesta.items.length === 1 ? 'propone 1 generación' : `proponen ${propuesta.items.length} generaciones`} con Higgsfield`}</h3>
        ${propuesta.error ? `<p class="alerta">${esc(propuesta.error)}</p>` : `<ol class="gens">${propuesta.items.map(filaPropuesta).join('')}</ol>`}
        ${previas}
        ${!propuesta.error && !cot ? `
          <p class="tenue">Primero consulta el costo. Higgsfield te lo da sin generar nada ni descontar créditos.</p>
          ${archivos.length ? `<p class="ojo">Para dar el costo, estos archivos <b>se subirán a tu cuenta de Higgsfield</b>: ${archivos.map((a) => `<code>${esc(a)}</code>`).join(', ')}</p>` : ''}` : ''}
        ${cot ? `<p class="ia__total" id="ia-saldo"></p><p class="ojo">Los créditos se descuentan de <b>tu</b> cuenta de Higgsfield. Una vez enviada, una generación no se puede cancelar desde aquí. El costo consultado vale 20 minutos.</p>` : ''}
        <div class="fila">
          ${propuesta.error ? '' : cot ? '<button class="btn" id="ia-aprobar"></button>' : `<button class="btn" id="ia-cotizar" ${validas.length ? '' : 'disabled'}>${archivos.length ? 'Subir archivos y consultar el costo' : 'Consultar el costo'}</button>`}
          <button class="btn btn--linea" id="ia-rechazar">No generar nada</button>
        </div>`;
      pintarTotal();
      return;
    }

    const listas = ronda.items.filter((i) => i.estado === 'lista').length;
    const dudosas = ronda.items.some((i) => i.estado === 'sin confirmar' || i.estado === 'error');
    cajaIA.innerHTML = `
      <p class="sobre mono">IA generativa · ronda ${ronda.n}</p>
      <h3>${trabajando ? 'Higgsfield está generando…' : !ronda.items.length ? 'No aprobaste la propuesta' : `${listas} de ${ronda.items.length} ${ronda.items.length === 1 ? 'lista' : 'listas'}`}</h3>
      ${ronda.items.length ? `<p class="tenue">Costo aprobado: ${creditos(ronda.total)}. El cobro final aparece en tu cuenta de Higgsfield.</p>
      <ol class="gens">${ronda.items.map((i) => `<li class="gen ${['error', 'sin confirmar'].includes(i.estado) ? 'gen--error' : ''}"><span class="pill ${i.estado === 'lista' ? 'pill--ok' : ''}"><i></i>${esc(i.estado)}</span>
        <div><p><b class="mono">${esc(i.id)}</b> · <span class="mono tenue">${esc(i.modelo)}</span></p>${i.archivos.map((a) => `<p class="mono tenue">${esc(a)}</p>`).join('')}${i.detalle ? `<p class="gen__error">${esc(i.detalle)}</p>` : ''}</div>
        <strong class="mono">${creditos(i.creditos)}</strong></li>`).join('')}</ol>` : '<p class="tenue">No se gastó ningún crédito.</p>'}
      ${previas}
      ${dudosas && !trabajando ? '<p class="ojo">La app no repite los envíos por su cuenta, para no cobrarte dos veces. Antes de volver a pedir una que no salió, revisa tu historial en Higgsfield.</p>' : ''}
      ${!pendiente ? '' : ultima?.puedeResponder && !app.activa
        ? '<div class="fila"><button class="btn" id="ia-continuar">Avisarle a Claude para que continúe</button><span class="tenue">Continúa la misma conversación y usa tu cuenta de Claude.</span></div>'
        : app.activa ? '' : `<p>Vuelve a tu terminal y pega este mensaje en la conversación:</p><div class="cmd"><code id="ia-mensaje">${ronda.items.length ? 'Ya se revisaron las generaciones. Lee .tamo/generaciones.json, usa lo que haya en assets/ia/ y continúa.' : 'No se aprobaron las generaciones. Busca una solución sin IA generativa y continúa.'}</code><button class="btn btn--mini btn--linea" data-copiar-de="ia-mensaje">Copiar</button></div>`}`;
  }

  cajaIA.addEventListener('change', (ev) => {
    const id = ev.target.dataset.gen; if (!id) return;
    if (ev.target.checked) elegidas.add(id); else elegidas.delete(id);
    pintarTotal();
  });
  cajaIA.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const ruta = `/api/proyectos/${p.id}`;
    if (b.id === 'ia-cotizar') tarea(b, 'Consultando…', async () => {
      const huella = ia.propuesta.huella;
      cot = { ...(await api(`${ruta}/cotizar`, {})), huella };
      elegidas = new Set(cot.items.filter((i) => !i.error && i.creditos != null).map((i) => i.id));
      await sondearIA(true);
    });
    if (b.id === 'ia-aprobar') tarea(b, 'Enviando…', async () => {
      const pedido = { cotizacion: cot.cotizacion, ids: cot.items.filter((i) => elegidas.has(i.id)).map((i) => i.id), total: total(), confirmado: true };
      cot = null; // esta cotización ya no se puede volver a usar
      try { await api(`${ruta}/aprobar`, pedido); } finally { await sondearIA(true); }
    });
    if (b.id === 'ia-rechazar') tarea(b, 'Guardando…', async () => { await api(`${ruta}/rechazar`, {}); cot = null; await sondearIA(true); });
    if (b.id === 'ia-continuar') tarea(b, 'Avisando…', async () => { await api('/api/responder', { id: p.id, generaciones: true, confirmado: true }); await sondear(); await sondearIA(true); });
  });

  revisar();
  sondear();
  return {
    /** Después de guardar: actualiza la carpeta, el comando y lo que podrá hacer Claude. */
    actualizar() { $('#pr-comandos').innerHTML = comandos(p); return revisar(); },
    desmontar() { montado = false; clearTimeout(reloj); },
  };
}
