// Las referencias que sube el usuario en «Tu propia referencia» (paso «Estilo visual»).
// Se preparan en el navegador (views/referencia.js) y, hasta que el proyecto se guarda, esperan aquí.
// Al guardar viajan con el proyecto y quedan en proyectos/<id>/referencias/propia-xxxxxx.jpg (server/index.mjs).

const CLAVE = 'tamo.referencias';
const memoria = {}; // por si el navegador ya no deja guardar más (cada archivo pesa unos cientos de KB)
export const MAX_REFERENCIAS = 3;
export const NOMBRE_REFERENCIA = /^propia-[a-z0-9]{6}\.jpg$/;

function leer() { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { return {}; } }
function escribir(m) { try { localStorage.setItem(CLAVE, JSON.stringify(m)); return true; } catch { return false; } }

/** Nombre nuevo y único: así una referencia que reemplaza a otra nunca se confunde con la anterior. */
export function nuevoNombre() {
  const letras = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return `propia-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => letras[b % 36]).join('')}.jpg`;
}

/** Guarda la imagen ya preparada hasta que el proyecto se guarde. */
export function apartar(archivo, dataUrl) {
  const m = leer(); m[archivo] = dataUrl;
  if (!escribir(m)) memoria[archivo] = dataUrl;
}

/** Las imágenes que todavía no están en la carpeta del proyecto: { 'propia-xxxxxx.jpg': 'data:image/jpeg;base64,…' }. */
export function pendientes(lista = []) {
  const m = { ...leer(), ...memoria }, r = {};
  for (const ref of Array.isArray(lista) ? lista : []) if (m[ref?.archivo]) r[ref.archivo] = m[ref.archivo];
  return r;
}

/** Ya se guardaron (o se quitaron): no hace falta tenerlas aquí. */
export function olvidar(archivos = []) {
  const m = leer();
  for (const a of archivos) { delete m[a]; delete memoria[a]; }
  escribir(m);
}
export function olvidarTodo() {
  try { localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ }
  for (const k of Object.keys(memoria)) delete memoria[k];
}

/** Dónde se ve: lo que aún no se guarda, desde aquí; lo guardado, desde la carpeta del proyecto. '' = se perdió. */
export function urlReferencia(p, ref) {
  return pendientes([ref])[ref?.archivo] || (p?.id && NOMBRE_REFERENCIA.test(ref?.archivo || '') ? `/media/${p.id}/ref/${ref.archivo}` : '');
}
