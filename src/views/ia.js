// IA generativa: Claude propone → Higgsfield da el costo → tú apruebas. Vive dentro de la ventana de producción.
// Nada de lo que gasta ocurre sin un clic que lo diga, y un envío nunca se repite solo.

import { esc, api, avisar, copiar } from '../main.js';

const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });
const creditos = (n) => `${numero.format(n)} ${n === 1 ? 'crédito' : 'créditos'}`;

/**
 * Monta el panel en `caja` para el proyecto `id`.
 *   estado()      → { puedeResponder, activa } de la producción, para saber si se le puede avisar a Claude.
 *   alContinuar() → avisa a Claude que ya están las generaciones (continúa la misma conversación).
 */
export function montarIA(caja, { id, estado, alContinuar }) {
  let montado = true, ocupado = false, reloj = null;
  let ia = null, firma = '', cot = null, elegidas = new Set();
  const ruta = `/api/proyectos/${id}`;

  const tarea = async (boton, texto, fn) => { // evita dobles clics mientras algo está en marcha
    if (ocupado) return;
    ocupado = true;
    const antes = boton.textContent; boton.disabled = true; boton.textContent = texto;
    try { await fn(); } catch (e) { avisar(e.message, true, 12000); }
    ocupado = false;
    if (boton.isConnected) { boton.disabled = false; boton.textContent = antes; }
    pintarTotal();
  };

  async function sondear(forzar) {
    clearTimeout(reloj);
    if (!montado) return;
    try {
      const g = await api(`${ruta}/generaciones`);
      if (!montado) return;
      if (cot && cot.huella !== g.propuesta?.huella) { cot = null; if (g.propuesta) avisar('La propuesta cambió. Vuelve a consultar el costo.', true); }
      ia = g;
      const e = estado();
      const nueva = JSON.stringify([g, cot?.cotizacion, e.puedeResponder, Boolean(e.activa)]);
      if (nueva !== firma || forzar) { firma = nueva; pintar(); }
    } catch { /* se vuelve a intentar */ }
    if (montado) reloj = setTimeout(sondear, 3000);
  }

  const total = () => (cot ? cot.items.filter((i) => elegidas.has(i.id)).reduce((s, i) => s + i.creditos, 0) : 0);
  function pintarTotal() {
    const b = caja.querySelector('#ia-aprobar'); if (!b || !cot) return;
    const t = total(), falta = cot.saldo != null && t > cot.saldo;
    b.disabled = ocupado || !elegidas.size || falta;
    b.textContent = elegidas.size ? `Aprobar y gastar ${creditos(t)}` : 'Elige al menos una';
    caja.querySelector('#ia-saldo').textContent = cot.saldo == null ? 'Higgsfield no informó tu saldo.'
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

  function pintar() {
    const { propuesta, ronda, trabajando, pendiente } = ia;
    caja.hidden = !propuesta && !ronda;
    if (caja.hidden) { caja.innerHTML = ''; return; }
    const { puedeResponder, activa } = estado();
    // Lo que ya se pagó y sigue en camino se muestra siempre, aunque haya una propuesta o una ronda más nueva.
    const enCamino = ia.porLlegar.filter((x) => propuesta || x.ronda !== ronda.n);
    const previas = enCamino.length ? `<p class="ojo">Todavía faltan por llegar, sin volver a cobrar: ${enCamino.map((x) => `<b>${esc(x.id)}</b> (ronda ${x.ronda})`).join(', ')}.</p>` : '';

    if (propuesta) {
      const validas = propuesta.items.filter((i) => !i.error), archivos = [...new Set(validas.flatMap((i) => i.archivos))];
      caja.innerHTML = `
        <p class="sobre mono">IA generativa · necesita tu aprobación</p>
        <h3>${propuesta.error ? 'La propuesta tiene un problema' : `Claude ${propuesta.items.length === 1 ? 'propone 1 generación' : `propone ${propuesta.items.length} generaciones`} con Higgsfield`}</h3>
        ${propuesta.error ? `<p class="alerta">${esc(propuesta.error)}</p>` : `<ol class="gens">${propuesta.items.map(filaPropuesta).join('')}</ol>`}
        ${previas}
        ${!propuesta.error && !cot ? `
          <p class="tenue">Primero consulta el costo. Higgsfield te lo da sin generar nada ni descontar créditos.</p>
          ${archivos.length ? `<p class="ojo">Para dar el costo, estos archivos <b>se subirán a tu cuenta de Higgsfield</b>: ${archivos.map((a) => `<code>${esc(a)}</code>`).join(', ')}</p>` : ''}` : ''}
        ${cot ? '<p class="ia__total" id="ia-saldo"></p><p class="ojo">Los créditos se descuentan de <b>tu</b> cuenta de Higgsfield. Una vez enviada, una generación no se puede cancelar desde aquí. El costo consultado vale 20 minutos.</p>' : ''}
        <div class="fila">
          ${propuesta.error ? '' : cot ? '<button class="btn" id="ia-aprobar"></button>' : `<button class="btn" id="ia-cotizar" ${validas.length ? '' : 'disabled'}>${archivos.length ? 'Subir archivos y consultar el costo' : 'Consultar el costo'}</button>`}
          <button class="btn btn--linea" id="ia-rechazar">No generar nada</button>
        </div>`;
      pintarTotal();
      return;
    }

    const listas = ronda.items.filter((i) => i.estado === 'lista').length;
    const dudosas = ronda.items.some((i) => i.estado === 'sin confirmar' || i.estado === 'error');
    const aviso = ronda.items.length ? 'Ya se revisaron las generaciones. Lee .tamo/generaciones.json, usa lo que haya en assets/ia/ y continúa.' : 'No se aprobaron las generaciones. Busca una solución sin IA generativa y continúa.';
    caja.innerHTML = `
      <p class="sobre mono">IA generativa · ronda ${ronda.n}</p>
      <h3>${trabajando ? 'Higgsfield está generando…' : !ronda.items.length ? 'No aprobaste la propuesta' : `${listas} de ${ronda.items.length} ${ronda.items.length === 1 ? 'lista' : 'listas'}`}</h3>
      ${ronda.items.length ? `<p class="tenue">Costo aprobado: ${creditos(ronda.total)}. El cobro final aparece en tu cuenta de Higgsfield.</p>
      <ol class="gens">${ronda.items.map((i) => `<li class="gen ${['error', 'sin confirmar'].includes(i.estado) ? 'gen--error' : ''}"><span class="pill ${i.estado === 'lista' ? 'pill--ok' : ''}"><i></i>${esc(i.estado)}</span>
        <div><p><b class="mono">${esc(i.id)}</b> · <span class="mono tenue">${esc(i.modelo)}</span></p>${i.archivos.map((a) => `<p class="mono tenue">${esc(a)}</p>`).join('')}${i.detalle ? `<p class="gen__error">${esc(i.detalle)}</p>` : ''}</div>
        <strong class="mono">${creditos(i.creditos)}</strong></li>`).join('')}</ol>` : '<p class="tenue">No se gastó ningún crédito.</p>'}
      ${previas}
      ${dudosas && !trabajando ? '<p class="ojo">La app no repite los envíos por su cuenta, para no cobrarte dos veces. Antes de volver a pedir una que no salió, revisa tu historial en Higgsfield.</p>' : ''}
      ${!pendiente ? '' : puedeResponder && !activa
        ? '<div class="fila"><button class="btn" id="ia-continuar">Avisarle a Claude para que continúe</button><span class="tenue">Continúa la misma conversación y usa tu cuenta de Claude.</span></div>'
        : activa ? '' : `<p>Vuelve a tu terminal y pega este mensaje en la conversación:</p><div class="cmd"><code id="ia-mensaje">${esc(aviso)}</code><button class="btn btn--mini btn--linea" data-copiar-de="ia-mensaje">Copiar</button></div>`}`;
  }

  caja.addEventListener('change', (ev) => {
    const g = ev.target.dataset.gen; if (!g) return;
    if (ev.target.checked) elegidas.add(g); else elegidas.delete(g);
    pintarTotal();
  });
  caja.addEventListener('click', (ev) => {
    const de = ev.target.closest('[data-copiar-de]');
    if (de) { const c = caja.querySelector(`#${de.dataset.copiarDe}`); if (c) copiar(c.textContent); return; }
    const b = ev.target.closest('button'); if (!b) return;
    if (b.id === 'ia-cotizar') tarea(b, 'Consultando…', async () => {
      const huella = ia.propuesta.huella;
      cot = { ...(await api(`${ruta}/cotizar`, {})), huella };
      elegidas = new Set(cot.items.filter((i) => !i.error && i.creditos != null).map((i) => i.id));
      await sondear(true);
    });
    if (b.id === 'ia-aprobar') tarea(b, 'Enviando…', async () => {
      const pedido = { cotizacion: cot.cotizacion, ids: cot.items.filter((i) => elegidas.has(i.id)).map((i) => i.id), total: total(), confirmado: true };
      cot = null; // esta cotización ya no se puede volver a usar
      try { await api(`${ruta}/aprobar`, pedido); } finally { await sondear(true); }
    });
    if (b.id === 'ia-rechazar') tarea(b, 'Guardando…', async () => { await api(`${ruta}/rechazar`, {}); cot = null; await sondear(true); });
    if (b.id === 'ia-continuar') tarea(b, 'Avisando…', async () => { await alContinuar(); await sondear(true); });
  });

  sondear();
  return {
    /** Vuelve a dibujar ya (por ejemplo, cuando Claude terminó su turno y ya se le puede avisar). */
    refrescar: () => sondear(true),
    desmontar() { montado = false; clearTimeout(reloj); },
  };
}

/** Consulta rápida para avisar en otras pantallas: ¿hay generaciones esperando una decisión tuya? */
export async function hayPendientesIA(id) {
  try { const g = await api(`/api/proyectos/${id}/generaciones`); return Boolean(g.propuesta || (g.ronda && g.pendiente)); } catch { return false; }
}
