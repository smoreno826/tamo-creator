// Storyboard con IA y «Tu propia referencia». Con un Claude falso: no gasta nada.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizarStoryboard, limpiarJson } from '../src/lib/storyboard.js';
import { briefMd, promptMd, storyboardMd, esfuerzoStoryboard } from '../src/lib/brief.js';
import { resumirAccion } from '../server/agente.mjs';
import { crearLaboratorio, encender, espera, hasta, PROYECTO } from './ayuda.mjs';

/* ── sin servidor ── */

test('lo que escribe la IA se revisa antes de llegar al Preview', () => {
  const crudo = '\uFEFF```json\n' + JSON.stringify({
    notas: 'Supuse el color.',
    escenas: [
      { papel: 'Gancho', duracion: '2,5', que_se_ve: 'Entra el título.', texto: 'Hola | mundo', segundos: [{ desde: 1, hasta: 2.5, que: 'se queda' }, { desde: 0, hasta: 1, que: 'sube' }, { desde: 9, hasta: 10, que: 'fuera de la escena' }] },
      { duracion: 999, que_se_ve: 'Cierre' },
    ],
  }) + '\n```';
  const r = normalizarStoryboard(JSON.parse(limpiarJson(crudo)));
  assert.equal(r.notas, 'Supuse el color.');
  assert.equal(r.escenas.length, 2);
  assert.deepEqual(r.escenas[0], { papel: 'Gancho', duracion: 2.5, descripcion: 'Entra el título.\n0–1 s · sube\n1–2.5 s · se queda', texto: 'Hola | mundo' });
  assert.equal(r.escenas[1].papel, 'Escena 2', 'sin papel, uno de cajón');
  assert.equal(r.escenas[1].duracion, 60, 'la duración se queda dentro de lo razonable');
  assert.throws(() => normalizarStoryboard({ escenas: [] }), /no trae escenas/);
  assert.throws(() => normalizarStoryboard({}), /no trae escenas/);
  assert.throws(() => normalizarStoryboard({ escenas: Array.from({ length: 31 }, () => ({ duracion: 1 })) }), /demasiadas/);
});

test('el encargo del storyboard pide solo el storyboard, con esfuerzo medido', () => {
  const p = { ...PROYECTO, escenas: [{ papel: 'Uno', duracion: 4, descripcion: '', texto: '' }, { papel: 'Dos', duracion: 6, descripcion: '', texto: '' }] };
  const completo = storyboardMd(p, 'completo'), detallar = storyboardMd(p, 'detallar');
  for (const t of [completo, detallar]) {
    assert.match(t, /STORYBOARD\.json/);
    assert.match(t, /no uses Hyperframes ni FFmpeg/);
    assert.match(t, /no te detengas a preguntar/);
    assert.match(t, /referencias\/estilo-cinetico\.jpg/);
  }
  assert.match(detallar, /Respeta exactamente cuántas son \(2\)/);
  assert.doesNotMatch(completo, /Respeta exactamente/);
  assert.deepEqual(['low', 'medium', 'high', 'xhigh', 'max', 'raro'].map((esfuerzo) => esfuerzoStoryboard({ esfuerzo })), ['medium', 'medium', 'high', 'high', 'high', 'medium']);
});

test('con su propia referencia, el brief le dice a Claude qué abrir y qué escribir', () => {
  const p = {
    ...PROYECTO, estilo: 'propia', notaReferencia: 'Los colores\ny la letra gruesa',
    referenciasPropias: [
      { archivo: 'propia-abc123.jpg', nombre: 'Póster | viejo', tipo: 'imagen' },
      { archivo: 'propia-def456.jpg', nombre: 'Anuncio', tipo: 'video', duracion: 12, cortes: 3, cuadros: [1, 3, 5, 7, 9, 11] },
      { archivo: '../fuera.jpg', nombre: 'Trampa', tipo: 'imagen' },
    ],
  };
  const brief = briefMd(p);
  assert.match(brief, /Referencia propia del usuario/);
  assert.match(brief, /`referencias\/propia-abc123\.jpg`: la imagen «Póster ' viejo»/);
  assert.match(brief, /seis cuadros del video «Anuncio» \(12 s\)/);
  assert.match(brief, /un corte cada 3\.0 s/);
  assert.match(brief, /Lo que quiere tomar de ahí:\*\* Los colores y la letra gruesa/);
  assert.match(brief, /REFERENCIA\.md/);
  assert.match(brief, /no reproduzcas logotipos/);
  assert.doesNotMatch(brief, /fuera\.jpg/, 'un nombre que no es de la app no llega al encargo');
  assert.match(promptMd(p), /qué tomaste de la referencia del usuario/);
  assert.match(storyboardMd(p), /escribe también `REFERENCIA\.md`/);
  assert.doesNotMatch(briefMd(PROYECTO), /REFERENCIA\.md/, 'con un estilo de la base no se pide');
});

test('junto a la barra se dice en palabras qué hace Claude', () => {
  const dir = path.join(os.tmpdir(), 'proyectos', 'uno');
  const casos = [
    [['Bash', { command: 'cd "' + dir + '" && cat BRIEF.md' }], 'Leyendo archivos del proyecto'],
    [['Bash', { command: 'npx hyperframes render composicion -o exports/v01.mp4' }], 'Renderizando el video'],
    [['Bash', { command: 'npx hyperframes@0.9.9 snapshot composicion --at 2' }], 'Sacando cuadros para revisarlos'],
    [['Bash', { command: '"C:/Program Files/Blender Foundation/blender.exe" -b escena.blend' }], 'Usando blender'],
    [['Bash', { command: 'ffmpeg -i a.mp4 exports/v02.mp4' }], 'Exportando el video'],
    [['Bash', { command: 'npm install gsap' }], 'Instalando lo que le falta'],
    [['Write', { file_path: path.join(dir, 'composicion', 'compositions', 'escena-01.html') }], 'Escribiendo …/compositions/escena-01.html'],
    [['Read', { file_path: path.join(dir, 'BRIEF.md') }], 'Leyendo BRIEF.md'],
    [['Read', { file_path: path.join(os.homedir(), 'otra', 'cosa.txt') }], 'Leyendo cosa.txt'],
    [['Skill', { skill: 'hyperframes' }], 'Consultando la guía de hyperframes'],
    [['RaroNuevo', {}], 'Usando RaroNuevo'],
  ];
  for (const [[nombre, entrada], esperado] of casos) assert.equal(resumirAccion(nombre, entrada, dir), esperado, `${nombre} ${JSON.stringify(entrada)}`);
});

/* ── con el servidor y un Claude falso ── */

let L, S;
before(async () => { L = crearLaboratorio(); S = await encender(L); });
after(async () => { await S?.apagar(); await espera(300); L?.borrar(); });

const guardar = (id, cambios = {}, archivos = {}, referencias) => S.pedir(`/api/proyectos/${id}`, { proyecto: { ...PROYECTO, ...cambios }, archivos, ...(referencias ? { referencias } : {}) });
const pedirIA = (id, extra = {}) => S.pedir(`/api/proyectos/${id}/storyboard`, { modelo: 'claude-sonnet-5-5', esfuerzo: 'medium', confirmado: true, ...extra });
const ver = async (id) => (await S.pedir(`/api/ejecucion?proyecto=${id}`)).datos;
const termino = (id) => hasta(async () => { const { proyecto } = await ver(id); return proyecto && !proyecto.viva && proyecto; });
const ENCARGO = storyboardMd(PROYECTO);

test('el storyboard con IA: pide confirmación, corre protegido y el Preview recibe escenas revisadas', async () => {
  await guardar('sb', {}, { 'STORYBOARD.md': ENCARGO });
  assert.deepEqual((await S.pedir('/api/proyectos/sb/storyboard')).datos, { t: null }, 'todavía no hay nada');
  assert.equal((await pedirIA('sb', { confirmado: false })).codigo, 400, 'sin confirmar no se gasta');
  assert.equal((await pedirIA('sb', { modelo: 'otro' })).codigo, 400);
  const antes = L.llamadas.claude().length;
  fs.writeFileSync(path.join(L.proyectos, 'sb', 'STORYBOARD.json'), '{"escenas":[{"papel":"Viejo","duracion":3}]}');

  assert.equal((await pedirIA('sb')).codigo, 202);
  const e = await termino('sb');
  assert.equal(e.estado, 'terminada');
  assert.equal(e.archivo, 'STORYBOARD.md');
  assert.equal(e.acceso, 'protegido');
  assert.equal(L.llamadas.claude().length, antes + 1);
  const c = L.llamadas.claude().at(-1);
  assert.equal(c.prompt.replace(/\r\n/g, '\n'), ENCARGO, 'el encargo llega tal cual, por la entrada y no por la línea de comandos');
  for (const a of ['acceptEdits', '.tamo/permisos.json', 'medium']) assert.ok(c.args.includes(a), a);
  assert.deepEqual(e.pasos.map((x) => x.estado), ['completed', 'completed', 'completed']);

  const r = (await S.pedir('/api/proyectos/sb/storyboard')).datos;
  assert.ok(r.t > 0);
  assert.deepEqual(r.escenas.map((x) => x.papel), ['Gancho', 'Desarrollo', 'Cierre'], 'es el nuevo: el viejo se quitó antes de empezar');
  assert.equal(r.escenas.reduce((s, x) => s + x.duracion, 0), PROYECTO.duracion);
  assert.match(r.escenas[1].descripcion, /^Tres datos aparecen uno tras otro\.\n0–1 s · primer dato\n1–2 s · segundo dato$/);
  assert.equal(r.notas, 'Storyboard de prueba (Claude falso).');
});

test('si la IA deja un STORYBOARD.json roto, se dice claro y no se usa', async () => {
  await guardar('roto', {}, { 'STORYBOARD.md': `${ENCARGO}\nSTORYBOARD-ROTO` });
  assert.equal((await pedirIA('roto')).codigo, 202);
  assert.equal((await termino('roto')).estado, 'terminada');
  const r = (await S.pedir('/api/proyectos/roto/storyboard')).datos;
  assert.ok(r.t > 0);
  assert.match(r.error, /no es un JSON válido/);
  assert.equal(r.escenas, undefined);
});

test('con Codex, sin encargo o con otra producción en curso, no empieza ni gasta', async () => {
  const antes = L.llamadas.claude().length;
  await guardar('codex', { plataforma: 'codex', modelo: 'gpt-5.5' }, { 'STORYBOARD.md': ENCARGO });
  assert.equal((await pedirIA('codex')).codigo, 400);
  await guardar('vacio');
  const sin = await pedirIA('vacio');
  assert.equal(sin.codigo, 404);
  assert.match(sin.datos.error, /Falta el encargo/);
  assert.equal((await ver('vacio')).activa, null, 'el lugar se soltó');

  await guardar('lento', {}, { 'PROMPT.md': 'LENTO' });
  assert.equal((await S.pedir('/api/ejecutar', { id: 'lento', archivo: 'PROMPT.md', modelo: 'claude-sonnet-5-5', esfuerzo: 'high', confirmado: true })).codigo, 202);
  assert.equal((await pedirIA('sb')).codigo, 409, 'una producción a la vez');
  assert.deepEqual((await S.pedir('/api/detener', {})).datos, { habia: true, detenido: true });
  assert.equal(L.llamadas.claude().length, antes + 1, 'solo arrancó la lenta');
});

test('las referencias propias se guardan en el proyecto, se sirven solas y se quitan al quitarlas', async () => {
  // Un JPEG mínimo (los bytes no se revisan: solo que venga como JPEG en base64).
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
  const url = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  const ref = { archivo: 'propia-abc123.jpg', nombre: 'Mi póster', tipo: 'imagen' };
  const r = await guardar('refs', { estilo: 'propia', referenciasPropias: [ref] }, {}, {
    'propia-abc123.jpg': url,
    'propia-ABC.jpg': url, // nombre que la app no hace
    '../fuera.jpg': url,
    'propia-zzz999.jpg': `data:image/png;base64,${jpeg.toString('base64')}`, // no es JPEG
  });
  assert.equal(r.codigo, 200);
  assert.deepEqual(r.datos.referencias, ['propia-abc123.jpg']);
  const carpeta = path.join(L.proyectos, 'refs', 'referencias');
  assert.deepEqual(fs.readdirSync(carpeta).filter((a) => a.startsWith('propia-')), ['propia-abc123.jpg']);
  assert.ok(!fs.existsSync(path.join(L.proyectos, 'fuera.jpg')));

  const img = await fetch(`${S.base}/media/refs/ref/propia-abc123.jpg`);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), jpeg);
  assert.equal((await fetch(`${S.base}/media/refs/ref/otra-cosa.jpg`)).status, 400, 'solo las referencias propias, nada más de la carpeta');
  assert.equal((await fetch(`${S.base}/media/refs/ref/propia-nooo00.jpg`)).status, 404);

  await guardar('refs', { estilo: 'propia', referenciasPropias: [ref] });
  assert.ok(fs.existsSync(path.join(carpeta, 'propia-abc123.jpg')), 'guardar sin volver a mandarla no la borra');
  await guardar('refs', { estilo: 'cinetico', referenciasPropias: [] });
  assert.ok(!fs.existsSync(path.join(carpeta, 'propia-abc123.jpg')), 'al quitarla, se borra del proyecto');
});
