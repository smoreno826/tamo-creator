// «Tu propia referencia» (paso «Estilo visual»): el usuario sube imágenes o videos y Claude toma de ahí la dirección de arte.
//
// Todo se prepara aquí, en el navegador, sin gastar nada: de una imagen se guarda una copia reducida; de un video,
// seis cuadros, su duración y cada cuánto cambia de plano (estimado). El archivo original no se copia ni se sube:
// lo que llega a la carpeta del proyecto es esa imagen (referencias/propia-xxxxxx.jpg), y Claude la verá al trabajar.

import { esc, avisar } from '../main.js';
import { MAX_REFERENCIAS, nuevoNombre, apartar, olvidar, urlReferencia } from '../lib/referencias.js';

const LADO_IMAGEN = 1600, CELDA = 640, MARGEN = 8;
const ES_VIDEO = /\.(mp4|m4v|webm|mov|mkv)$/i, ES_IMAGEN = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;

/* ── preparar los archivos ── */
function aJpeg(canvas) {
  let calidad = 0.86, url;
  do { url = canvas.toDataURL('image/jpeg', calidad); calidad -= 0.1; } while (url.length > 1.4e6 && calidad > 0.45);
  return url;
}

async function prepararImagen(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('no pude abrir esa imagen. Prueba con JPG, PNG o WebP.'));
      i.src = url;
    });
    const k = Math.min(1, LADO_IMAGEN / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); // JPEG no guarda transparencia
    g.drawImage(img, 0, 0, c.width, c.height);
    return { dataUrl: aJpeg(c), meta: { tipo: 'imagen', ancho: img.naturalWidth, alto: img.naturalHeight } };
  } finally { URL.revokeObjectURL(url); }
}

function esperar(v, evento, ms) {
  return new Promise((ok, mal) => {
    const fin = (error) => { clearTimeout(reloj); v.removeEventListener(evento, bien); v.removeEventListener('error', malo); error ? mal(error) : ok(); };
    const bien = () => fin(), malo = () => fin(new Error('el navegador no puede abrir ese video. Prueba con MP4 (H.264) o WebM.'));
    const reloj = setTimeout(() => fin(new Error('el video tardó demasiado en abrir.')), ms);
    v.addEventListener(evento, bien); v.addEventListener('error', malo);
  });
}

async function prepararVideo(archivo, progreso) {
  const url = URL.createObjectURL(archivo);
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: url });
  try {
    await esperar(v, 'loadeddata', 20000);
    const d = v.duration;
    if (!Number.isFinite(d) || d <= 0 || !v.videoWidth) throw new Error('no pude leer la duración ni la imagen de ese video.');
    const ir = async (t) => { const listo = esperar(v, 'seeked', 10000); v.currentTime = Math.max(0, Math.min(t, d - 0.04)); await listo; };

    // Seis cuadros repartidos en todo el video, en una sola hoja (3 × 2).
    const ancho = v.videoWidth >= v.videoHeight ? CELDA : Math.round(CELDA * 0.5625);
    const alto = Math.round((ancho * v.videoHeight) / v.videoWidth);
    const hoja = Object.assign(document.createElement('canvas'), { width: 3 * ancho + 4 * MARGEN, height: 2 * alto + 3 * MARGEN });
    const g = hoja.getContext('2d');
    g.fillStyle = '#1b1d1a'; g.fillRect(0, 0, hoja.width, hoja.height);
    const cuadros = [];
    for (let i = 0; i < 6; i++) {
      await ir((d * (i + 0.5)) / 6);
      g.drawImage(v, MARGEN + (i % 3) * (ancho + MARGEN), MARGEN + Math.floor(i / 3) * (alto + MARGEN), ancho, alto);
      cuadros.push(Math.round(v.currentTime * 10) / 10);
      progreso((i + 1) / 6 * 0.3);
    }

    // Ritmo: cada cuánto cambia de plano. Se compara una miniatura cada cuarto de segundo (o menos, si es largo);
    // un salto grande entre dos miniaturas cuenta como corte. Es aproximado, y en videos largos no se mide.
    let cortes = null;
    const paso = Math.max(0.25, d / 120);
    if (paso <= 0.5) {
      const mini = Object.assign(document.createElement('canvas'), { width: 32, height: 18 }).getContext('2d', { willReadFrequently: true });
      const difs = []; let previo = null;
      const total = Math.floor(d / paso);
      for (let k = 0; k < total; k++) {
        await ir(paso / 2 + k * paso);
        mini.drawImage(v, 0, 0, 32, 18);
        const px = mini.getImageData(0, 0, 32, 18).data, gris = new Float32Array(576);
        for (let j = 0; j < 576; j++) gris[j] = (px[j * 4] * 0.299 + px[j * 4 + 1] * 0.587 + px[j * 4 + 2] * 0.114) / 255;
        if (previo) { let s = 0; for (let j = 0; j < 576; j++) s += Math.abs(gris[j] - previo[j]); difs.push(s / 576); }
        previo = gris;
        progreso(0.3 + (0.7 * (k + 1)) / total);
      }
      const orden = [...difs].sort((a, b) => a - b), mediana = orden[Math.floor(orden.length / 2)] || 0;
      const umbral = Math.max(0.12, mediana * 3);
      cortes = difs.filter((x) => x > umbral).length;
    }
    return {
      dataUrl: aJpeg(hoja),
      meta: { tipo: 'video', duracion: Math.round(d * 10) / 10, ancho: v.videoWidth, alto: v.videoHeight, cuadros, rejilla: { c: 3, f: 2, w: ancho, h: alto, m: MARGEN }, cortes },
    };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}

/* ── lo que se ve ── */
const lista = (p) => (Array.isArray(p.referenciasPropias) ? p.referenciasPropias : []);
const resumen = (r) => (r.tipo === 'video'
  ? `Video · ${r.duracion} s${Number.isFinite(r.cortes) ? ` · ≈ un corte cada ${(r.duracion / (r.cortes + 1)).toFixed(1)} s` : ''}`
  : `Imagen · ${r.ancho}×${r.alto}`);

function htmlLista(p) {
  return lista(p).map((r) => {
    const url = urlReferencia(p, r);
    return `<li class="ref">
      <span class="ref__img">${url ? `<img src="${esc(url)}" alt="" loading="lazy" />` : '<span class="tenue">Se perdió: vuelve a subirla</span>'}</span>
      <span class="ref__txt"><b>${esc(r.nombre)}</b><span class="mono tenue">${esc(resumen(r))}</span></span>
      <button type="button" class="enlace enlace--malo" data-ref-quitar="${esc(r.archivo)}" aria-label="Quitar ${esc(r.nombre)}">Quitar</button>
    </li>`;
  }).join('');
}

/** Lo que va en la tarjeta de la rejilla: la primera referencia o, si no hay, la invitación a subirla. */
export function miniaturaPropia(p) {
  const r = lista(p)[0], url = r ? urlReferencia(p, r) : '';
  return `${url ? `<img class="estilo__ref" src="${esc(url)}" alt="" />` : `<span class="estilo__subir" aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L7 9m5-5 5 5M4 15v4h16v-4"/></svg><b class="mono">Sube tu referencia</b></span>`}<i class="estilo__cat mono">Tuya</i>`;
}

/** La ficha de la derecha cuando el estilo es «Tu propia referencia». */
export function htmlReferencia(p) {
  const n = lista(p).length;
  return `<div class="ref-panel" id="ref-panel">
    <p class="sobre mono">Tuya · dirección de arte</p>
    <h2>Tu propia referencia</h2>
    <p>Sube imágenes o videos con el look que buscas: un póster, un fotograma, un anuncio que te guste. Claude los estudia (paleta, tipografía, composición, textura y ritmo) y escribe con eso la dirección de arte de tu video.</p>
    <ul class="ref-lista" id="ref-lista">${htmlLista(p)}</ul>
    <div class="ref-soltar" id="ref-soltar" ${n >= MAX_REFERENCIAS ? 'hidden' : ''}>
      <label class="btn btn--linea">Elegir archivos<input type="file" id="ref-archivo" accept="image/*,video/*" multiple hidden /></label>
      <span class="tenue">o arrástralos aquí · hasta ${MAX_REFERENCIAS} · imagen (JPG, PNG, WebP) o video (MP4, WebM)</span>
    </div>
    <p class="mono tenue ref-estado" id="ref-estado" role="status"></p>
    <label class="campo"><span>¿Qué quieres tomar de ahí? (opcional)</span>
      <textarea id="ref-nota" rows="3" maxlength="600" placeholder="Ej. los colores y la letra gruesa; el ritmo rápido de los cortes. No me gusta el grano.">${esc(p.notaReferencia || '')}</textarea></label>
    <details class="plegable"><summary>Cómo la usa Claude</summary>
      <p>De una imagen se guarda una copia reducida. De un video, seis cuadros repartidos, su duración y un cálculo de cada cuánto cambia de plano: Claude no puede ver el video en movimiento, así que el ritmo lo deduce de eso y de lo que escribas arriba.</p>
      <p>Antes de diseñar, Claude anota en <code>REFERENCIA.md</code> lo que entendió (paleta, tipografía, composición, ritmo y qué evitar), para que puedas revisarlo. Es una guía: no copia logotipos, personajes, fotos ni textos de tu referencia.</p>
    </details>
    <p class="ojo">El resultado se acerca a tu referencia, pero no la iguala: depende del modelo y del esfuerzo. Usa referencias que tengas derecho a usar como inspiración.</p>
    <p class="tenue estilo-detalle__nota">Tus archivos se preparan en tu computadora y solo la imagen resultante se guarda en la carpeta del proyecto. Claude la verá cuando trabaje, con tu cuenta.</p>
  </div>`;
}

/**
 * Conecta la ficha. `alCambiar` se llama cuando cambia la lista (para actualizar la tarjeta de la rejilla).
 * Devuelve { elegir } para abrir el selector de archivos (por ejemplo, al elegir la tarjeta por primera vez).
 */
export function montarReferencia(panel, app, { alCambiar = () => {} } = {}) {
  const p = app.proyecto;
  const $ = (s) => panel.querySelector(s);
  let ocupado = false;
  const estado = (t) => { $('#ref-estado').textContent = t; };
  const repintar = () => {
    $('#ref-lista').innerHTML = htmlLista(p);
    $('#ref-soltar').hidden = lista(p).length >= MAX_REFERENCIAS;
    alCambiar();
  };

  async function agregar(archivos) {
    if (ocupado) return avisar('Espera a que termine de preparar el archivo anterior.', true);
    const validos = [...archivos].filter((f) => /^(image|video)\//.test(f.type) || ES_VIDEO.test(f.name) || ES_IMAGEN.test(f.name));
    if (!validos.length) return avisar('Ese archivo no es una imagen ni un video.', true);
    const libres = MAX_REFERENCIAS - lista(p).length;
    if (validos.length > libres) avisar(`Caben ${MAX_REFERENCIAS} referencias: ${libres ? `tomé ${libres === 1 ? 'la primera' : `las primeras ${libres}`}` : 'quita una para agregar otra'}.`, true);
    ocupado = true;
    try {
      for (const f of validos.slice(0, Math.max(0, libres))) {
        const nombre = f.name.slice(0, 80);
        estado(`Preparando «${nombre}»…`);
        try {
          const video = f.type.startsWith('video/') || ES_VIDEO.test(f.name);
          const r = video ? await prepararVideo(f, (x) => estado(`Preparando «${nombre}» · ${Math.round(x * 100)} %`)) : await prepararImagen(f);
          if (!panel.isConnected) return;
          const archivo = nuevoNombre();
          apartar(archivo, r.dataUrl);
          p.referenciasPropias = [...lista(p), { archivo, nombre, ...r.meta }];
          app.guardarBorrador();
          repintar();
        } catch (e) { avisar(`«${nombre}»: ${e.message}`, true, 9000); }
      }
    } finally { ocupado = false; if (panel.isConnected) estado(''); }
  }

  const entrada = $('#ref-archivo');
  entrada.addEventListener('change', () => { const f = [...entrada.files]; entrada.value = ''; agregar(f); });
  panel.addEventListener('click', (ev) => {
    const q = ev.target.closest('[data-ref-quitar]'); if (!q) return;
    p.referenciasPropias = lista(p).filter((r) => r.archivo !== q.dataset.refQuitar);
    olvidar([q.dataset.refQuitar]);
    app.guardarBorrador();
    repintar();
  });
  $('#ref-nota').addEventListener('input', (ev) => { p.notaReferencia = ev.target.value; app.guardarBorrador(); });
  // También se pueden soltar los archivos encima de la ficha.
  panel.addEventListener('dragover', (ev) => { if (ev.dataTransfer?.types?.includes('Files')) { ev.preventDefault(); panel.classList.add('is-soltando'); } });
  panel.addEventListener('dragleave', (ev) => { if (!panel.contains(ev.relatedTarget)) panel.classList.remove('is-soltando'); });
  panel.addEventListener('drop', (ev) => { ev.preventDefault(); panel.classList.remove('is-soltando'); if (ev.dataTransfer?.files?.length) agregar(ev.dataTransfer.files); });
  return { elegir: () => { if (lista(p).length < MAX_REFERENCIAS) entrada.click(); } };
}
