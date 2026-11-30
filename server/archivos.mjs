// Guardar sin dejar archivos a medias.
// En Windows, cambiar un archivo falla por un instante si algo lo está leyendo (la propia app, un antivirus…).
// Por eso se reintenta durante unos segundos antes de darse por vencido.

import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const PASAJERO = new Set(['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY']);

export async function conReintentos(fn, intentos = 40) {
  for (let k = 1; ; k++) {
    try { return await fn(); } catch (e) {
      if (k >= intentos || !PASAJERO.has(e.code)) throw e;
      await new Promise((ok) => setTimeout(ok, Math.min(20 * k, 200)));
    }
  }
}

export async function guardarJson(ruta, datos) {
  await fsp.mkdir(path.dirname(ruta), { recursive: true });
  const temporal = `${ruta}.${crypto.randomUUID().slice(0, 8)}.tmp`;
  try {
    await fsp.writeFile(temporal, JSON.stringify(datos, null, 1));
    await conReintentos(() => fsp.rename(temporal, ruta));
  } catch (e) { await fsp.rm(temporal, { force: true }).catch(() => {}); throw e; }
}
