// Videos de muestra: los de cada estilo (public/estilos/<id>.mp4) y los de cada tipo de video (public/tipos/<id>.mp4).
// Son cortos, sin sonido y en ciclo.
// Solo se cargan y se reproducen mientras están a la vista.
//
// Se reproducen solas aunque el sistema pida «reducir el movimiento»: aquí la animación es el contenido que
// viniste a comparar, no un adorno (lo que sí se reduce con ese ajuste es el movimiento de la interfaz).
// A cambio, siempre hay un botón para pausarlas, y la app recuerda tu elección. En pausa se queda la portada
// y cada muestra corre únicamente mientras apuntas a su tarjeta o la enfocas.

import { muestraDe } from '../data/estilos.js';

const CLAVE = 'tamo.muestras';
/** ¿Las muestras se reproducen solas? Sí, salvo que las hayas pausado. */
export const muestrasEnMarcha = () => { try { return localStorage.getItem(CLAVE) !== 'pausa'; } catch { return true; } };
const etiqueta = () => (muestrasEnMarcha() ? 'Pausar muestras' : 'Reproducir muestras');

/** El <video> de un estilo (o de un tipo de video, con `grupo = 'tipos'`). Va sin `src`: lo pone `montarMuestras` cuando hace falta. */
export function htmlMuestra(id, clase = '', grupo = 'estilos') {
  const m = grupo === 'tipos' ? { video: `/tipos/${id}.mp4`, portada: `/tipos/${id}.jpg` } : muestraDe(id);
  return `<video class="muestra ${clase}" muted loop playsinline disablepictureinpicture preload="none" poster="${m.portada}" data-src="${m.video}" aria-hidden="true" tabindex="-1"></video>`;
}

/** Botón para pausar o reanudar todas las muestras de la app. */
export const botonMuestras = () => `<button type="button" class="btn-muestras mono" data-muestras="${muestrasEnMarcha() ? 'marcha' : 'pausa'}">${etiqueta()}</button>`;

const tocar = (v) => {
  if (!v.getAttribute('src')) v.src = v.dataset.src;
  v.play().catch(() => { /* sin reproducción automática: se queda la portada */ });
};
// Soltar el video lo regresa a su portada (el cuadro que mejor representa al estilo) y libera el decodificador.
const soltar = (v) => { v.pause(); if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); } };

document.addEventListener('click', (ev) => {
  const b = ev.target.closest?.('[data-muestras]');
  if (!b) return;
  try { localStorage.setItem(CLAVE, muestrasEnMarcha() ? 'pausa' : 'marcha'); } catch { /* sin almacenamiento: no hay cómo recordarlo */ return; }
  document.querySelectorAll('[data-muestras]').forEach((x) => { x.dataset.muestras = muestrasEnMarcha() ? 'marcha' : 'pausa'; x.textContent = etiqueta(); });
  window.dispatchEvent(new CustomEvent('tamo:muestras'));
});

/** Activa las muestras que haya dentro de `raiz`. Devuelve la función para apagarlas al salir de la pantalla. */
export function montarMuestras(raiz) {
  const videos = [...raiz.querySelectorAll('video.muestra')];
  if (!videos.length) return () => {};
  const corte = new AbortController(), opciones = { signal: corte.signal };
  const aLaVista = new Set();
  const aplicar = () => {
    for (const v of videos) {
      if (!muestrasEnMarcha()) soltar(v);
      else if (aLaVista.has(v)) tocar(v);
      else v.pause();
    }
  };
  let observador = null;
  if ('IntersectionObserver' in window) {
    observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) { if (e.isIntersecting) aLaVista.add(e.target); else aLaVista.delete(e.target); }
      aplicar();
    }, { threshold: 0.2 });
    videos.forEach((v) => observador.observe(v));
  } else { videos.forEach((v) => aLaVista.add(v)); aplicar(); }

  // En pausa: la muestra corre solo mientras apuntas a su tarjeta o la enfocas.
  for (const v of videos) {
    const tarjeta = v.closest('[data-muestra]') || v.parentElement;
    const ver = () => { if (!muestrasEnMarcha()) tocar(v); };
    const dejar = () => { if (!muestrasEnMarcha()) soltar(v); };
    tarjeta.addEventListener('pointerenter', ver, opciones);
    tarjeta.addEventListener('pointerleave', dejar, opciones);
    tarjeta.addEventListener('focusin', ver, opciones);
    tarjeta.addEventListener('focusout', dejar, opciones);
  }
  window.addEventListener('tamo:muestras', aplicar, opciones);
  return () => { observador?.disconnect(); corte.abort(); videos.forEach(soltar); };
}
