// Cada versión del video (v01.mp4, v02.mp4…) tiene sus propias correcciones y sus propios ajustes.
// Así, lo que ya se corrigió en v01 no aparece en v02 ni se vuelve a mandar.

import { slug } from './brief.js';

/** Identificador de la versión. Un video abierto desde la computadora nunca se mezcla con uno del proyecto. */
export const claveDe = (nombre, local = false) => `${local ? 'local:' : ''}${nombre}`;

export function revisionDe(p, clave) {
  p.revisiones ||= {};
  if (!Object.hasOwn(p.revisiones, clave)) {
    // Proyectos de antes de separar por versión: lo que había se queda en la primera versión que se abra.
    p.revisiones[clave] = { correcciones: p.correcciones || [], ajustes: p.ajustes || {} };
    delete p.correcciones;
    delete p.ajustes;
  }
  const r = p.revisiones[clave];
  r.correcciones ||= [];
  r.ajustes ||= {};
  return r;
}

export const cuantasCorrecciones = (p, clave) => (Object.hasOwn(p.revisiones || {}, clave) ? p.revisiones[clave].correcciones?.length || 0 : 0);

/** Nombre base de los archivos de una revisión: "v01" → CORRECCIONES-v01.md y v01-c01.png */
export const baseDe = (nombre, local = false) => `${local ? 'local-' : ''}${slug(nombre.replace(/\.mp4$/i, ''))}`;
