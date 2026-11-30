// Créditos de Higgsfield: nada se gasta sin aprobación y nada se cobra dos veces. Con un Higgsfield falso: no gasta nada.
import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearLaboratorio, espera, hasta } from './ayuda.mjs';

let L, hf, dir, n = 0, base, descargas;
const fetchReal = globalThis.fetch;

before(async () => {
  L = crearLaboratorio();
  process.env.PATH = L.env.PATH; // desde aquí, este proceso solo ve las herramientas falsas
  process.env.TAMO_LAB = L.lab;
  hf = await import('../server/higgsfield.mjs');
});
beforeEach(() => {
  const id = `p${++n}`;
  dir = path.join(L.proyectos, id);
  fs.mkdirSync(path.join(dir, '.tamo'), { recursive: true });
  base = { dir, id, carpetas: [] };
  L.modo({});
  fs.rmSync(path.join(L.lab, 'higgsfield.jsonl'), { force: true });
  descargas = [];
  globalThis.fetch = async (url) => { descargas.push(String(url)); return new Response('video-falso', { headers: { 'content-type': 'video/mp4' } }); };
});
after(async () => { globalThis.fetch = fetchReal; await espera(300); L?.borrar(); });

const item = (id, extra = {}) => ({ id, descripcion: 'Toma', modelo: 'video_uno', parametros: { prompt: `Niña dice "hola" & sonríe | 100% --wait\n${id}`, duration: 5 }, ...extra });
const proponer = (...items) => fs.writeFileSync(path.join(dir, 'GENERACIONES.json'), JSON.stringify({ generaciones: items }));
const ver = () => hf.consultarGeneraciones(base);
const creadas = () => L.llamadas.higgsfield('generate', 'create');
const listo = () => hasta(async () => { const g = await ver(); return !g.trabajando && g; });
const aprobar = (q, ids, total) => hf.aprobar({ ...base, cotizacion: q.cotizacion, ids, total });

test('consultar el costo no genera nada y no muestra el correo', async () => {
  proponer(item('toma-01'), item('toma-02', { modelo: 'modelo_malo' }));
  const q = await hf.cotizar(base);
  assert.deepEqual(q.items.map((i) => i.creditos), [12.5, null]);
  assert.equal(q.items[1].error, 'Unknown params: inventado');
  assert.equal(q.saldo, 100);
  assert.equal(creadas().length, 0);
  assert.ok(!JSON.stringify([q, await hf.cuenta(), await ver()]).includes('privado@'));
  await assert.rejects(aprobar(q, ['toma-02'], 0), /sin costo confirmado/);
  assert.equal(creadas().length, 0);
});

test('genera exactamente lo aprobado, una sola vez, y lo descarga', async () => {
  proponer(item('toma-01'), item('toma-02'), item('toma-03'));
  const q = await hf.cotizar(base);
  const costo = L.llamadas.higgsfield('generate', 'cost').find((a) => a.join('\n').includes('toma-02'));
  assert.equal(hf.hayGeneraciones(), false);
  await aprobar(q, ['toma-02', 'toma-03'], 25);
  assert.equal(hf.hayGeneraciones(), true, 'mientras tanto, el acceso directo no debe reiniciar la app');
  const g = await listo();
  assert.equal(hf.hayGeneraciones(), false);
  assert.equal(creadas().length, 2);
  const creada = creadas().find((a) => a.join('\n').includes('toma-02'));
  assert.deepEqual(creada.slice(2), costo.slice(2), 'se manda lo mismo que se cotizó');
  assert.ok(creada.includes('--prompt=Niña dice "hola" & sonríe | 100% --wait\ntoma-02'), 'el texto llega intacto');
  assert.deepEqual(g.ronda.items.map((i) => [i.id, i.estado, i.archivos]), [['toma-02', 'lista', ['assets/ia/toma-02.mp4']], ['toma-03', 'lista', ['assets/ia/toma-03.mp4']]]);
  assert.equal(fs.readFileSync(path.join(dir, 'assets', 'ia', 'toma-02.mp4'), 'utf8'), 'video-falso');
  assert.equal(descargas.length, 2);
  assert.equal(g.propuesta, null);
  assert.equal(g.pendiente, true);
  const aviso = await hf.mensajeParaAgente(dir);
  assert.match(aviso, /toma-02: assets\/ia\/toma-02\.mp4/);
  assert.match(aviso, /No aprobadas.*toma-01/);
  await hf.marcarAvisada(dir);
  assert.equal((await ver()).pendiente, false);
  await assert.rejects(aprobar(q, ['toma-01'], 12.5), /ya venció o ya se usó/);
  assert.equal(creadas().length, 2);
});

test('un doble clic no cobra doble', async () => {
  proponer(item('toma-01'));
  const q = await hf.cotizar(base);
  const r = await Promise.allSettled([aprobar(q, ['toma-01'], 12.5), aprobar(q, ['toma-01'], 12.5), aprobar(q, ['toma-01'], 12.5)]);
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
  await listo();
  assert.equal(creadas().length, 1);
});

test('no gasta si cambia el total, la propuesta o un archivo, o si no alcanza el saldo', async () => {
  fs.writeFileSync(path.join(dir, 'foto.png'), 'una');
  const conFoto = () => item('toma-01', { parametros: { prompt: 'x', start_image: 'foto.png' } });
  proponer(conFoto());
  await assert.rejects(aprobar(await hf.cotizar(base), ['toma-01'], 12), /no coincide/);
  await assert.rejects(aprobar(await hf.cotizar(base), [], 0), /al menos una/);
  await assert.rejects(aprobar(await hf.cotizar(base), ['toma-01', 'toma-01'], 25), /al menos una/);

  let q = await hf.cotizar(base);
  proponer(conFoto(), item('toma-99'));
  await assert.rejects(aprobar(q, ['toma-01'], 12.5), /cambiaron/);

  proponer(conFoto());
  q = await hf.cotizar(base);
  fs.writeFileSync(path.join(dir, 'foto.png'), 'otra foto distinta');
  await assert.rejects(aprobar(q, ['toma-01'], 12.5), /cambiaron/);

  q = await hf.cotizar(base);
  L.modo({ saldo: 5 });
  await assert.rejects(aprobar(q, ['toma-01'], 12.5), /No te alcanzan/);

  L.modo({});
  q = await hf.cotizar(base);
  await assert.rejects(hf.aprobar({ ...base, id: 'otro', cotizacion: q.cotizacion, ids: ['toma-01'], total: 12.5 }), /venció/);
  assert.equal(creadas().length, 0);
  assert.ok(L.llamadas.higgsfield('generate', 'cost').at(-1).includes(`--start-image=${path.join(dir, 'foto.png')}`));
});

test('solo se suben archivos del proyecto o de tus grabaciones, y solo con opciones permitidas', async () => {
  const fuera = path.join(L.lab, 'privado.png'), grabaciones = path.join(L.lab, `grabaciones-${n}`);
  fs.writeFileSync(fuera, 'x'); fs.mkdirSync(grabaciones); fs.writeFileSync(path.join(grabaciones, 'toma.mp4'), 'x');
  const p = (parametros) => item(`t${Math.random().toString(36).slice(2, 8)}`, { parametros });
  proponer(
    p({ prompt: 'x', image: fuera }), p({ prompt: 'x', 'image-references': ['../../privado.png'] }), p({ prompt: 'x', image: 'no-existe.png' }),
    p({ prompt: 'x', logo: fuera }), p({ prompt: 'x', wait: true }), p({ prompt: 'x', json: 1 }), p({ '--prompt': 'x' }), p({ prompt: { a: 1 } }),
    item('MAL'), item('bien', { modelo: 'workflow' }), item('bien2', { modelo: '--help' }),
    p({ prompt: 'x', video: path.join(grabaciones, 'toma.mp4') }),
  );
  const { items } = await hf.leerPropuesta(dir, [grabaciones]);
  assert.deepEqual(items.map((i) => Boolean(i.error)), [...Array(11).fill(true), false]);
  assert.match(items[0].error, /fuera del proyecto/);
  assert.match((await hf.leerPropuesta(dir, [])).items.at(-1).error, /fuera del proyecto/);
  proponer(item('igual'), item('igual'));
  assert.match((await hf.leerPropuesta(dir)).items[1].error, /repetido/);
  proponer(...Array.from({ length: 21 }, (_, i) => item(`t${i}`)));
  assert.match((await hf.leerPropuesta(dir)).error, /demasiadas/);
  fs.writeFileSync(path.join(dir, 'GENERACIONES.json'), '{ roto');
  await assert.rejects(hf.cotizar(base), /no es un JSON válido/);
  assert.equal(creadas().length, 0);
});

test('si Higgsfield no confirma o rechaza, no se reintenta', async () => {
  for (const [modo, estado] of [['mudo', 'sin confirmar'], ['error', 'error']]) {
    L.modo({ create: modo });
    const antes = creadas().length;
    proponer(item(`toma-${modo}`));
    await aprobar(await hf.cotizar(base), [`toma-${modo}`], 12.5);
    assert.equal((await listo()).ronda.items[0].estado, estado);
    for (let k = 0; k < 3; k++) await ver();
    await espera(400);
    assert.equal(creadas().length, antes + 1);
    assert.match(await hf.mensajeParaAgente(dir), /No propongas repetirlas/);
  }
});

test('si la app se cierra a la mitad, retoma lo enviado sin volver a cobrar', async () => {
  const trabajo = '0a1b2c3d-1111-4222-8333-444455556666';
  const i = (id, estado, trabajos = []) => ({ id, descripcion: '', modelo: 'video_uno', creditos: 12.5, estado, trabajos, archivos: [], detalle: '' });
  fs.writeFileSync(path.join(dir, '.tamo', 'generaciones.json'), JSON.stringify({ rondas: [{ n: 1, total: 37.5, avisada: false, rechazadas: [], items: [i('a', 'generando', [trabajo]), i('b', 'enviando'), i('c', 'en fila')] }] }));
  await ver();
  const g = await listo();
  assert.deepEqual(g.ronda.items.map((x) => x.estado), ['lista', 'sin confirmar', 'no enviada']);
  assert.equal(L.llamadas.higgsfield('generate', 'wait')[0][2], trabajo);
  assert.equal(creadas().length, 0);
});

test('si la descarga falla, se puede repetir gratis; si Higgsfield falla, se dice', async () => {
  globalThis.fetch = async () => { throw new Error('sin internet'); };
  proponer(item('toma-01'));
  await aprobar(await hf.cotizar(base), ['toma-01'], 12.5);
  const g = await listo();
  assert.equal(g.ronda.items[0].estado, 'generando');
  assert.match(g.ronda.items[0].detalle, /sin volver a cobrar/);
  assert.equal(g.pendiente, false);
  await assert.rejects(hf.mensajeParaAgente(dir), /Todavía no hay resultados/);
  assert.equal(creadas().length, 1);
  // Se corta a la mitad de la descarga: no debe quedar ningún archivo incompleto.
  globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(10)); c.error(new Error('se cortó')); } }), { headers: { 'content-type': 'video/mp4' } });
  proponer(item('toma-02'));
  await aprobar(await hf.cotizar(base), ['toma-02'], 12.5);
  assert.match((await listo()).ronda.items[0].detalle, /sin volver a cobrar/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'assets', 'ia')), []);

  L.modo({ estado: 'nsfw' });
  proponer(item('toma-03'));
  await aprobar(await hf.cotizar(base), ['toma-03'], 12.5);
  assert.match((await listo()).ronda.items[0].detalle, /no la pudo generar \(nsfw\)/);
});

test('una toma pagada se sigue esperando aunque se apruebe otra ronda', async () => {
  const conInternet = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('sin internet'); };
  proponer(item('toma-01'));
  await aprobar(await hf.cotizar(base), ['toma-01'], 12.5);
  assert.deepEqual((await listo()).porLlegar.map((x) => [x.ronda, x.id]), [[1, 'toma-01']]);
  proponer(item('toma-02'));
  assert.deepEqual((await ver()).porLlegar.map((x) => x.id), ['toma-01'], 'se ve aunque haya otra propuesta');

  globalThis.fetch = conInternet;
  await aprobar(await hf.cotizar(base), ['toma-02'], 12.5);
  assert.deepEqual((await listo()).porLlegar, []);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'assets', 'ia')).sort(), ['toma-01.mp4', 'toma-02.mp4']);
  assert.equal(creadas().length, 2, 'cada una se envió una sola vez');
  assert.match(await hf.mensajeParaAgente(dir), /toma-01\.mp4[\s\S]*toma-02\.mp4/);

  // Con el mismo nombre en otra ronda, no se sobrescribe la anterior.
  proponer(item('toma-01'));
  await aprobar(await hf.cotizar(base), ['toma-01'], 12.5);
  assert.deepEqual((await listo()).ronda.items[0].archivos, ['assets/ia/toma-01-v2.mp4']);
});

test('si no se puede guardar, no envía a ciegas; y si ya envió, no pierde el resultado', async () => {
  // Se cambia la carpeta de estado por un archivo: guardar ahí falla de verdad.
  proponer(item('toma-01'));
  let q = await hf.cotizar(base);
  fs.rmSync(path.join(dir, '.tamo'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.tamo'), 'estorbo');
  await assert.rejects(aprobar(q, ['toma-01'], 12.5));
  assert.equal(creadas().length, 0, 'sin registro no se envía');
  fs.rmSync(path.join(dir, '.tamo'));

  const errores = []; const original = console.error; console.error = (t) => errores.push(String(t));
  try {
    L.modo({ estorbar: path.join(dir, '.tamo') });
    q = await hf.cotizar(base);
    await aprobar(q, ['toma-01'], 12.5);
    await hasta(() => fs.existsSync(path.join(dir, 'assets', 'ia', 'toma-01.mp4')));
  } finally { console.error = original; }
  assert.equal(creadas().length, 1);
  assert.ok(errores.some((e) => /Trabajos enviados: [0-9a-f-]{36}/.test(e)), 'el número de trabajo queda anotado');
});

test('rechazar no gasta nada y deja un aviso para el agente', async () => {
  proponer(item('toma-01'));
  const q = await hf.cotizar(base);
  await hf.rechazar(base);
  await assert.rejects(aprobar(q, ['toma-01'], 12.5), /venció/);
  const g = await ver();
  assert.equal(g.propuesta, null);
  assert.equal(g.pendiente, true);
  assert.match(await hf.mensajeParaAgente(dir), /No se generó ninguna[\s\S]*toma-01/);
  await assert.rejects(hf.rechazar(base), /No hay ninguna propuesta/);
  assert.equal(creadas().length, 0);
});

test('reconoce los números de trabajo sin confundirlos', () => {
  const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222', otro = '99999999-9999-4999-8999-999999999999';
  assert.deepEqual(hf.trabajosDe(JSON.stringify([a, b])), [a, b]);
  assert.deepEqual(hf.trabajosDe(JSON.stringify([{ id: a, workspace_id: otro, params: { image: otro } }])), [a]);
  assert.deepEqual(hf.trabajosDe(JSON.stringify({ id: otro, jobs: [{ id: a }, { id: b }] })), [a, b]);
  assert.deepEqual(hf.trabajosDe(JSON.stringify({ job_ids: [a] })), [a]);
  assert.deepEqual(hf.trabajosDe(`Trabajo ${a} creado`), [a]);
  assert.deepEqual(hf.trabajosDe(JSON.stringify({ ok: true })), []);
});
