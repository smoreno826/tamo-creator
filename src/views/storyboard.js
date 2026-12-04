import { esc, ir, avisar, api, copiar, quitarAviso } from '../main.js';
import { ESTILOS, FORMATOS, PLATAFORMAS, ESFUERZOS } from '../data/opciones.js';
import { estimar, estimarStoryboard, fmtPct, fmtK } from '../lib/estimador.js';
import { briefMd, promptMd, storyboardMd, esfuerzoStoryboard, comando, tc, storyboardBase } from '../lib/brief.js';
import { muestraDe, estiloDe } from '../data/estilos.js';
import { urlReferencia } from '../lib/referencias.js';
import { htmlProduccion, montarProduccion } from './produccion.js';
import { abrirFoco } from './foco.js';

const total = (p) => p.escenas.reduce((s, e) => s + (Number(e.duracion) || 0), 0);

/* ── storyboard con IA: Claude (o Codex, por terminal) lo escribe y tú lo corriges abajo ── */
const MODOS_IA = {
  completo: { titulo: 'Todo el storyboard', texto: 'Propone las escenas desde cero (cuántas, su orden, duración y texto) y lo que pasa en cada segundo.' },
  detallar: { titulo: 'Solo el segundo a segundo', texto: 'Respeta tus escenas tal como están (orden, duración y texto) y escribe qué se ve y qué se mueve en cada segundo.' },
};
const modoIA = (p) => (p.storyboardModo === 'detallar' ? 'detallar' : 'completo');

function htmlIA(app) {
  const p = app.proyecto, claude = p.plataforma === 'claude', modo = modoIA(p);
  const esfuerzo = esfuerzoStoryboard(p), e = estimarStoryboard(p, esfuerzo, app.calibracion);
  const modelo = PLATAFORMAS[p.plataforma]?.modelos.find((m) => m.id === p.modelo)?.titulo || p.modelo;
  const gasto = e.pct == null ? 'pago por uso' : `≈ ${fmtPct(e.pct)} de una ventana de 5 h (${fmtPct(e.rango[0])} a ${fmtPct(e.rango[1])})`;
  return `
    <section class="sb-ia" id="sb-ia" aria-labelledby="sb-ia-titulo">
      <div class="sb-ia__texto">
        <p class="sobre mono">Con IA · opcional</p>
        <h2 id="sb-ia-titulo">Que ${claude ? 'Claude' : 'Codex'} escriba el storyboard</h2>
        <p class="tenue">Lee tu brief y ${p.estilo === 'propia' ? 'tu referencia' : 'la muestra de tu estilo'}, y escribe cada escena con sus indicaciones segundo a segundo. Después lo corriges abajo como quieras: nada se produce hasta que tú lo decidas.</p>
      </div>
      <div class="sb-ia__control">
        <div class="segmento" role="group" aria-label="Qué escribe la IA">${Object.entries(MODOS_IA).map(([k, m]) => `<button type="button" class="opcion opcion--seg ${k === modo ? 'is-on' : ''}" data-ia-modo="${k}" aria-pressed="${k === modo}">${m.titulo}</button>`).join('')}</div>
        <p class="tenue sb-ia__modo" id="sb-ia-modo">${MODOS_IA[modo].texto}</p>
        ${claude ? `
        <p class="mono tenue sb-ia__uso">Tu cuenta de Claude · ${esc(modelo)} · esfuerzo ${esc(ESFUERZOS.find((x) => x.id === esfuerzo)?.titulo.toLowerCase())} · ${gasto} · tarda unos ${e.min}–${e.max} min · estimado</p>
        <label class="check"><input type="checkbox" id="sb-ia-ok" /> <span>Entiendo que esto usa <b>mi</b> cuenta de Claude y que reemplaza las escenas de abajo (lo puedo deshacer).</span></label>
        <div class="fila"><button class="btn" id="sb-ia-ir" disabled>Escribir con Claude</button><span class="tenue" id="sb-ia-aviso"></span></div>` : `
        <p class="tenue">Con Codex se pide desde tu terminal: guarda el encargo, copia los comandos uno por uno y, cuando Codex termine, carga lo que escribió. Usa tu cuenta.</p>
        <div class="fila"><button class="btn btn--linea" id="sb-ia-preparar">Guardar el encargo</button><button class="btn btn--linea" id="sb-ia-cargar">Ya terminó: cargar su storyboard</button></div>
        <div id="sb-ia-comandos"></div>`}
      </div>
      <div class="sb-ia__hecho" id="sb-ia-hecho" hidden></div>
    </section>`;
}

function tarjeta(e, i, n) {
  return `<li class="escena" data-i="${i}">
    <header><span class="mono">${String(i + 1).padStart(2, '0')}</span>
      <input class="escena__papel" data-k="papel" value="${esc(e.papel)}" aria-label="Papel de la escena ${i + 1}" />
      <label class="escena__dur mono"><input type="number" min="0.5" max="60" step="0.5" data-k="duracion" value="${e.duracion}" aria-label="Duración en segundos" /> s</label>
    </header>
    <textarea data-k="descripcion" rows="${Math.min(9, Math.max(3, String(e.descripcion || '').split('\n').length + 1))}" aria-label="Qué se ve" placeholder="Qué se ve y qué se mueve">${esc(e.descripcion)}</textarea>
    <input data-k="texto" value="${esc(e.texto)}" placeholder="Texto en pantalla (opcional)" aria-label="Texto en pantalla" />
    <footer>
      <button class="enlace" data-ver>Ver</button>
      <button class="enlace" data-mover="-1" ${i === 0 ? 'disabled' : ''}>Subir</button>
      <button class="enlace" data-mover="1" ${i === n - 1 ? 'disabled' : ''}>Bajar</button>
      <button class="enlace enlace--malo" data-borrar ${n <= 1 ? 'disabled' : ''}>Quitar</button>
    </footer>
  </li>`;
}

export function render(app) {
  const p = app.proyecto;
  if (!p.tipo || !p.estilo) return `<section class="bloque"><h1>Preview</h1><p class="intro">Primero responde el asistente para tener algo que previsualizar.</p><button class="btn" id="ir-nuevo">Ir al asistente</button></section>`;
  if (!p.escenas?.length) p.escenas = storyboardBase(p);
  const f = FORMATOS.find((x) => x.id === p.formato);
  return `
  <section class="bloque sb">
    <div class="cinta" role="note"><strong>PREVIEW</strong> Esto no es tu video final. Es un storyboard interactivo para decidir orden, tiempos y texto <b>antes</b> de gastar uso de tu cuenta. El movimiento real lo produce tu agente.</div>
    <div class="bloque__cab"><div><p class="sobre mono">${esc(p.formato)} · ${p.fps} fps</p><h1>${esc(p.nombre || 'Storyboard')}</h1></div>
      <span class="mono" id="sb-total"></span></div>
    ${htmlIA(app)}

    <div class="sb__cuerpo">
      <div class="sb__visor">
        <div class="visor" style="aspect-ratio:${f.w}/${f.h};--ar:${(f.w / f.h).toFixed(4)}">
          <canvas id="sb-canvas"></canvas>
          <span class="sello mono">PREVIEW · NO FINAL</span>
        </div>
        <div class="transporte">
          <button class="btn btn--redondo" id="sb-play" aria-label="Reproducir"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>
          <span class="mono" id="sb-tc">00:00:00</span>
          <div class="pista" id="sb-pista" role="slider" tabindex="0" aria-label="Posición en el storyboard" aria-valuemin="0"></div>
        </div>
      </div>
      <ol class="escenas" id="sb-escenas">${p.escenas.map((e, i) => tarjeta(e, i, p.escenas.length)).join('')}</ol>
    </div>
    <div class="fila"><button class="btn btn--linea" id="sb-agregar">Agregar escena</button><button class="btn btn--linea" id="sb-guardar">Guardar storyboard</button></div>
  </section>

  <section class="bloque producir">
    <p class="sobre mono">Cuando el storyboard te convenza</p>
    <h2>Producir el video</h2>
    <div class="dos dos--ancha">
      <div id="sb-produccion">${htmlProduccion(app)}</div>
      <aside class="estimado" id="sb-estimado"></aside>
    </div>
    <p class="tenue">Cuando el agente termine, el video aparece en <code>exports/</code> y lo revisas en <a class="enlace" href="#/revision">Revisión</a>.</p>
  </section>`;
}

export function montar(el, app) {
  const p = app.proyecto;
  el.querySelector('#ir-nuevo')?.addEventListener('click', () => ir('nuevo'));
  const canvas = el.querySelector('#sb-canvas'); if (!canvas) return;
  const estilo = estiloDe(p.estilo) || ESTILOS[0];
  const f = FORMATOS.find((x) => x.id === p.formato);
  const W = 960, H = Math.round((960 * f.h) / f.w);
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const pista = el.querySelector('#sb-pista');
  let t = 0, sonando = false, ultimo = 0, vivo = true;

  const escenaEn = (seg) => { let a = 0; for (let i = 0; i < p.escenas.length; i++) { const d = Number(p.escenas[i].duracion) || 0; if (seg < a + d) return { i, local: seg - a, d }; a += d; } return { i: p.escenas.length - 1, local: 0, d: 1 }; };

  // El fondo es la muestra animada del estilo: da una idea de cómo se mueve, no del resultado (por eso el sello).
  // Con «Tu propia referencia», el fondo es la referencia misma (de un video, un cuadro distinto por escena).
  const refs = p.estilo === 'propia' ? (p.referenciasPropias || []).map((r) => ({ r, img: Object.assign(new Image(), { src: urlReferencia(p, r) }) })).filter((x) => x.img.src) : [];
  const muestra = refs.length ? null : muestraDe(estilo.id);
  const fondo = muestra ? Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: muestra.video }) : null;
  const portada = muestra ? Object.assign(new Image(), { src: muestra.portada }) : null; // se ve mientras carga el video
  let escenaVista = -1;
  function pintarReferencia(i) {
    g.fillStyle = estilo.fondo; g.fillRect(0, 0, W, H);
    const { r, img } = refs[i % refs.length];
    if (!img.complete || !img.naturalWidth) return;
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    const q = r.rejilla;
    if (r.tipo === 'video' && q?.w && q?.h) { // hoja de 3 × 2 cuadros: se toma uno
      const k = Math.floor(i / refs.length) % 6, escala = img.naturalWidth / (3 * q.w + 4 * q.m);
      sx = (q.m + (k % 3) * (q.w + q.m)) * escala; sy = (q.m + Math.floor(k / 3) * (q.h + q.m)) * escala; sw = q.w * escala; sh = q.h * escala;
    }
    const llenar = Math.max(W / sw, H / sh), caber = Math.min(W / sw, H / sh);
    const k = W / H >= 1.2 ? llenar : Math.sqrt(llenar * caber);
    g.drawImage(img, sx, sy, sw, sh, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
  }
  function pintarFondo(i, local) {
    if (!fondo) return pintarReferencia(i);
    const listo = fondo.readyState >= 2, D = fondo.duration || 6;
    if (sonando) {
      // Cada escena arranca en otro punto del ciclo, para que se note el cambio.
      if (i !== escenaVista && listo) { escenaVista = i; fondo.currentTime = (i * 1.7) % D; }
      if (fondo.paused) fondo.play().catch(() => { /* sin reproducción: se queda el cuadro */ });
    } else {
      escenaVista = -1;
      if (!fondo.paused) fondo.pause();
      const objetivo = (local + i * 1.7) % D;
      if (listo && !fondo.seeking && Math.abs(fondo.currentTime - objetivo) > 0.12) fondo.currentTime = objetivo;
    }
    g.fillStyle = estilo.fondo; g.fillRect(0, 0, W, H);
    const img = listo ? fondo : portada.complete && portada.naturalWidth ? portada : null;
    if (!img) return;
    const iw = listo ? fondo.videoWidth : portada.naturalWidth, ih = listo ? fondo.videoHeight : portada.naturalHeight;
    // En horizontal llena el cuadro. En vertical o cuadrado se recorta menos y lo que sobra lleva el color de fondo del estilo.
    const llenar = Math.max(W / iw, H / ih), caber = Math.min(W / iw, H / ih);
    const k = W / H >= 1.2 ? llenar : Math.sqrt(llenar * caber);
    g.drawImage(img, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
  }

  function pintarPista() {
    const T = total(p) || 1; let a = 0;
    pista.innerHTML = p.escenas.map((e, i) => { const w = ((Number(e.duracion) || 0) / T) * 100; const h = `<i style="left:${(a / T) * 100}%;width:${w}%"><span class="mono">${i + 1}</span></i>`; a += Number(e.duracion) || 0; return h; }).join('') + '<b id="sb-cabezal"></b>';
    pista.setAttribute('aria-valuemax', T.toFixed(1));
    const dif = Math.abs(T - p.duracion);
    el.querySelector('#sb-total').innerHTML = `${T.toFixed(1)} s en ${p.escenas.length} escenas${dif > 0.6 ? ` <span class="ojo-txt">(pediste ${p.duracion} s)</span>` : ''}`;
  }
  function cuadro(ms) {
    if (!vivo || !canvas.isConnected) return;
    const T = total(p) || 1;
    if (sonando) { t += (ms - ultimo) / 1000; if (t >= T) { t = 0; sonando = false; boton(); } }
    ultimo = ms;
    const { i, local, d } = escenaEn(t); const e = p.escenas[i];
    pintarFondo(i, local);
    // rótulo de la escena y su texto en pantalla, encima del dibujo
    g.fillStyle = 'rgba(27,29,26,.78)'; g.fillRect(0, H - 92, W, 92);
    g.fillStyle = '#ffb700'; g.font = '500 20px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`${String(i + 1).padStart(2, '0')} · ${(e.papel || '').toUpperCase()}`, 28, H - 62);
    g.fillStyle = '#fff8ef'; g.font = '600 26px Poppins, sans-serif';
    g.fillText((e.texto || e.descripcion || '').slice(0, 58), 28, H - 28);
    const alfa = Math.min(1, i ? local / 0.25 : 1, (d - local) / 0.25); // corte suave entre escenas; la primera no empieza en negro
    if (alfa < 1) { g.fillStyle = `rgba(27,29,26,${1 - Math.max(0, alfa)})`; g.fillRect(0, 0, W, H); }
    el.querySelector('#sb-tc').textContent = tc(t, p.fps);
    const cab = el.querySelector('#sb-cabezal'); if (cab) cab.style.left = `${(t / T) * 100}%`;
    pista.setAttribute('aria-valuenow', t.toFixed(1));
    el.querySelectorAll('.escena').forEach((li, k) => li.classList.toggle('is-on', k === i));
    requestAnimationFrame(cuadro);
  }
  const boton = () => { const b = el.querySelector('#sb-play'); b.setAttribute('aria-label', sonando ? 'Pausar' : 'Reproducir'); b.innerHTML = sonando ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'; };
  el.querySelector('#sb-play').addEventListener('click', () => { sonando = !sonando; boton(); });
  const buscar = (ev) => { const r = pista.getBoundingClientRect(); t = Math.max(0, Math.min(0.999, (ev.clientX - r.left) / r.width)) * total(p); };
  pista.addEventListener('pointerdown', (ev) => { pista.setPointerCapture(ev.pointerId); buscar(ev); pista.onpointermove = buscar; });
  pista.addEventListener('pointerup', () => { pista.onpointermove = null; });
  pista.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowRight') t = Math.min(total(p) - 0.01, t + 0.5); if (ev.key === 'ArrowLeft') t = Math.max(0, t - 0.5); });

  /* edición de escenas */
  const lista = el.querySelector('#sb-escenas');
  const relistar = () => { lista.innerHTML = p.escenas.map((e, i) => tarjeta(e, i, p.escenas.length)).join(''); pintarPista(); pintarEstimado(); app.guardarBorrador(); };
  lista.addEventListener('input', (ev) => {
    const li = ev.target.closest('.escena'); const k = ev.target.dataset.k; if (!li || !k) return;
    p.escenas[li.dataset.i][k] = k === 'duracion' ? Math.max(0.5, Number(ev.target.value) || 0.5) : ev.target.value;
    if (k === 'duracion') pintarPista();
    app.guardarBorrador();
  });
  lista.addEventListener('click', (ev) => {
    const li = ev.target.closest('.escena'); if (!li) return; const i = Number(li.dataset.i);
    if ('ver' in ev.target.dataset) { let a = 0; for (let k = 0; k < i; k++) a += Number(p.escenas[k].duracion) || 0; t = a + 0.3; }
    if (ev.target.dataset.mover) { const j = i + Number(ev.target.dataset.mover); [p.escenas[i], p.escenas[j]] = [p.escenas[j], p.escenas[i]]; relistar(); }
    if ('borrar' in ev.target.dataset) { p.escenas.splice(i, 1); t = 0; relistar(); }
  });
  el.querySelector('#sb-agregar').addEventListener('click', () => { p.escenas.splice(Math.max(1, p.escenas.length - 1), 0, { papel: 'Nueva escena', duracion: 3, descripcion: '', texto: '' }); relistar(); });

  const guardar = () => app.guardar({ 'BRIEF.md': briefMd(p), 'PROMPT.md': promptMd(p) });
  const panel = montarProduccion(el.querySelector('#sb-produccion'), app, { guardar });

  /* storyboard con IA */
  const ia = el.querySelector('#sb-ia');
  let anteriores = null, ocupadoIA = false;
  const pintarBotonIA = () => {
    const b = el.querySelector('#sb-ia-ir'); if (!b) return;
    const activa = app.activa;
    b.disabled = ocupadoIA || !el.querySelector('#sb-ia-ok').checked || Boolean(activa);
    el.querySelector('#sb-ia-aviso').textContent = activa ? (activa.id === p.id ? 'Claude está trabajando en este proyecto.' : 'Claude está trabajando en otro proyecto.') : '';
  };
  function pintarHecho(notas = '', extra = '') {
    const caja = el.querySelector('#sb-ia-hecho');
    caja.hidden = false;
    caja.innerHTML = `<p><b>La IA escribió el storyboard de abajo.</b> Revísalo y corrige lo que quieras: cada renglón «0–0.8 s · …» es lo que pasa en ese momento.</p>
      ${extra ? `<p class="ojo">${esc(extra)}</p>` : ''}${notas ? `<p class="tenue">Nota de la IA: ${esc(notas)}</p>` : ''}
      ${anteriores ? '<button type="button" class="btn btn--mini btn--linea" id="sb-ia-deshacer">Deshacer y volver a mis escenas</button>' : ''}`;
  }
  function aplicar(r) {
    anteriores = p.escenas.map((e) => ({ ...e }));
    const respetar = modoIA(p) === 'detallar' && r.escenas.length === p.escenas.length;
    p.escenas = respetar ? p.escenas.map((e, i) => ({ ...e, descripcion: r.escenas[i].descripcion })) : r.escenas;
    p.storyboardAplicado = r.t; p.storyboardVisto = r.t;
    t = 0; relistar();
    pintarHecho(r.notas, modoIA(p) === 'detallar' && !respetar ? 'La IA cambió el número de escenas, así que se usó su versión completa.' : '');
    guardar().catch(() => { /* queda en el borrador; se guarda con el siguiente cambio */ });
    avisar('Listo: el storyboard de la IA ya está en las escenas. Corrige lo que quieras.');
  }
  /** Busca lo que escribió la IA y, si es nuevo, lo pone en las escenas. */
  async function cargarIA(avisarSiNada = false, yaTermino = false) {
    if (!p.id) { if (avisarSiNada) avisar('Primero guarda el encargo.', true); return; }
    if (!yaTermino && app.activa?.id === p.id) return; // todavía está escribiendo (la vigilancia general puede ir un poco atrás de la ventana)
    let r;
    try { r = await api(`/api/proyectos/${p.id}/storyboard`); } catch (e) { if (avisarSiNada) avisar(e.message, true); return; }
    if (!vivo) return;
    if (r.error) {
      if (avisarSiNada || r.t > (p.storyboardVisto || 0)) { p.storyboardVisto = r.t; app.guardarBorrador(); avisar(r.error, true, 12000); }
      return;
    }
    if (!r.t || r.t <= (p.storyboardAplicado || 0)) { if (avisarSiNada) avisar('Todavía no encuentro un storyboard nuevo (STORYBOARD.json) en la carpeta del proyecto.', true); return; }
    aplicar(r);
  }
  const alTerminarIA = (ev) => { if (ev.detail?.id === p.id && ev.detail.estado === 'terminada') cargarIA(false, true); if (vivo) pintarBotonIA(); };
  window.addEventListener('tamo:produccion', alTerminarIA);

  ia.addEventListener('click', async (ev) => {
    const m = ev.target.closest('[data-ia-modo]');
    if (m) {
      p.storyboardModo = m.dataset.iaModo; app.guardarBorrador();
      ia.querySelectorAll('[data-ia-modo]').forEach((x) => { x.classList.toggle('is-on', x === m); x.setAttribute('aria-pressed', x === m); });
      el.querySelector('#sb-ia-modo').textContent = MODOS_IA[modoIA(p)].texto;
      return;
    }
    if (ev.target.closest('#sb-ia-deshacer') && anteriores) {
      p.escenas = anteriores; anteriores = null; t = 0; relistar();
      el.querySelector('#sb-ia-hecho').hidden = true;
      guardar().catch(() => {});
      return avisar('Volviste a tus escenas de antes.');
    }
    const de = ev.target.closest('[data-copiar-de]');
    if (de) { const c = ia.querySelector(`#${de.dataset.copiarDe}`); if (c) copiar(c.textContent); return; }
    if (ev.target.closest('#sb-ia-cargar')) return cargarIA(true);
    if (ev.target.closest('#sb-ia-preparar')) { // Codex: por terminal
      try {
        await app.guardar({ 'BRIEF.md': briefMd(p), 'PROMPT.md': promptMd(p), 'STORYBOARD.md': storyboardMd(p, modoIA(p)) });
        el.querySelector('#sb-ia-comandos').innerHTML = `
          <div class="cmd"><code id="sb-ia-cd">${esc(`cd "${p.carpeta}"`)}</code><button class="btn btn--mini btn--linea" data-copiar-de="sb-ia-cd">Copiar</button></div>
          <div class="cmd"><code id="sb-ia-cmd">${esc(comando(p, 'STORYBOARD.md'))}</code><button class="btn btn--mini btn--linea" data-copiar-de="sb-ia-cmd">Copiar</button></div>
          <p class="tenue">Cuando termine, presiona «Ya terminó: cargar su storyboard».</p>`;
        await panel.actualizar();
      } catch (e) { avisar(e.message, true); }
      return;
    }
    const b = ev.target.closest('#sb-ia-ir');
    if (!b || ocupadoIA) return;
    ocupadoIA = true; b.disabled = true; b.textContent = 'Preparando…';
    try {
      const esfuerzo = esfuerzoStoryboard(p), e = estimarStoryboard(p, esfuerzo, app.calibracion);
      await app.guardar({ 'BRIEF.md': briefMd(p), 'PROMPT.md': promptMd(p), 'STORYBOARD.md': storyboardMd(p, modoIA(p)) });
      await api(`/api/proyectos/${p.id}/storyboard`, { modelo: p.modelo, esfuerzo, confirmado: true, estimado: { min: e.min, max: e.max } });
      el.querySelector('#sb-ia-ok').checked = false;
      quitarAviso();
      abrirFoco(p.id); // la ventana de producción muestra su avance y deja detenerlo
    } catch (e) { avisar(e.message, true, 12000); }
    finally { ocupadoIA = false; if (b.isConnected) b.textContent = 'Escribir con Claude'; if (vivo) pintarBotonIA(); }
  });
  el.querySelector('#sb-ia-ok')?.addEventListener('change', pintarBotonIA);
  pintarBotonIA();

  el.querySelector('#sb-guardar').addEventListener('click', async () => {
    try { await guardar(); await panel.actualizar(); avisar('Storyboard guardado en BRIEF.md.'); } catch (e) { avisar(e.message, true); }
  });

  function pintarEstimado() {
    const e = estimar(p, app.calibracion);
    el.querySelector('#sb-estimado').innerHTML = `<p class="sobre mono">Estimado honesto</p>
      <div class="estimado__nivel estimado__nivel--${e.nivel}"><strong>${e.pct == null ? 'Pago por uso' : `≈ ${fmtPct(e.pct)}`}</strong><span>${e.pct == null ? '' : `de una ventana de 5 h (${esc(e.plan.titulo)}), con ${p.rondas} ${p.rondas === 1 ? 'ronda' : 'rondas'} de corrección`}</span></div>
      ${e.pctPrimera == null ? '' : `<p class="mono tenue">Solo la primera pasada: ≈ ${fmtPct(e.pctPrimera)} · ${fmtK(e.tokens.primera)} tokens</p>`}
      <p>${e.texto}</p>${e.avisos.map((a) => `<p class="ojo">${esc(a)}</p>`).join('')}
      <p class="tenue">Estimación propia, no dato oficial. Se afina en el paso «Cuenta, modelo y costo».</p>`;
  }

  pintarPista(); pintarEstimado(); requestAnimationFrame((ms) => { ultimo = ms; cuadro(ms); });
  cargarIA();
  return () => { vivo = false; panel.desmontar(); window.removeEventListener('tamo:produccion', alTerminarIA); if (fondo) { fondo.pause(); fondo.removeAttribute('src'); fondo.load(); } };
}
