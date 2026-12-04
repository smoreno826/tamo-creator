// El storyboard que escribe la IA (STORYBOARD.json en la carpeta del proyecto) antes de ponerlo en el Preview.
// Claude puede equivocarse con el formato: aquí se acota todo y, si no sirve, se dice por qué con claridad.
// Lo usan el servidor (al leerlo) y las pruebas.

const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const numero = (v) => { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v); return Number.isFinite(n) ? n : null; };
const dec = (s) => String(Math.round(s * 10) / 10);

/** Quita lo que a veces rodea al JSON (marca de orden de bytes o un bloque ```json). */
export function limpiarJson(t) {
  const s = String(t ?? '').replace(/^\uFEFF/, '').trim();
  const m = /^```(?:json)?\s*\n([\s\S]*?)\n```\s*$/i.exec(s);
  return m ? m[1] : s;
}

/**
 * { escenas: [{ papel, duracion, que_se_ve, texto, segundos: [{ desde, hasta, que }] }], notas }
 *   → { escenas: [{ papel, duracion, descripcion, texto }], notas }
 * El segundo a segundo queda dentro de `descripcion`, un renglón por momento («0–0.8 s · …»), para corregirlo a mano.
 */
export function normalizarStoryboard(datos) {
  const lista = Array.isArray(datos?.escenas) ? datos.escenas : null;
  if (!lista?.length) throw new Error('no trae escenas');
  if (lista.length > 30) throw new Error('trae demasiadas escenas');
  const escenas = lista.map((e, i) => {
    const duracion = Math.min(60, Math.max(0.5, Math.round((numero(e?.duracion) ?? 3) * 10) / 10));
    const momentos = (Array.isArray(e?.segundos) ? e.segundos : [])
      .map((s) => ({ desde: numero(s?.desde), hasta: numero(s?.hasta), que: texto(s?.que, 240) }))
      .filter((s) => s.que && s.desde != null && s.desde >= 0 && s.desde < duracion)
      .sort((a, b) => a.desde - b.desde)
      .slice(0, 16);
    const lineas = momentos.map((s, k) => {
      const siguiente = momentos[k + 1]?.desde ?? duracion;
      const fin = Math.min(duracion, s.hasta != null && s.hasta > s.desde ? s.hasta : siguiente);
      return `${dec(s.desde)}–${dec(fin)} s · ${s.que}`;
    });
    const resumen = texto(e?.que_se_ve ?? e?.descripcion, 400);
    return {
      papel: texto(e?.papel, 40) || `Escena ${i + 1}`,
      duracion,
      descripcion: [resumen, ...lineas].filter(Boolean).join('\n').slice(0, 2400),
      texto: texto(e?.texto, 200),
    };
  });
  return { escenas, notas: texto(datos?.notas, 600) };
}
