// Producir, responder y detener. Con un Claude falso: no gasta nada.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { crearLaboratorio, encender, espera, hasta, PROYECTO } from './ayuda.mjs';

let L, S;
before(async () => { L = crearLaboratorio(); S = await encender(L); });
after(async () => { await S?.apagar(); await espera(300); L?.borrar(); });

const guardar = (id, cambios = {}, prompt = 'Haz el video: animación y señal ✔') => S.pedir(`/api/proyectos/${id}`, { proyecto: { ...PROYECTO, ...cambios }, archivos: { 'PROMPT.md': prompt } });
const producir = (id, extra = {}) => S.pedir('/api/ejecutar', { id, archivo: 'PROMPT.md', modelo: 'claude-sonnet-5-5', esfuerzo: 'high', confirmado: true, ...extra });
const ver = async (id) => (await S.pedir(`/api/ejecucion?proyecto=${id}`)).datos;
const termino = (id) => hasta(async () => { const { proyecto } = await ver(id); return proyecto && !proyecto.viva && proyecto; });

test('produce: el encargo llega con acentos, con sus permisos y fuera de otra sesión', async () => {
  await guardar('uno');
  assert.equal((await producir('uno')).codigo, 202);
  const e = await termino('uno');
  assert.equal(e.estado, 'terminada');
  assert.equal(e.resultado, 'Listo.');
  assert.deepEqual(e.bloqueados, ['Ejecuta: curl ejemplo']);
  assert.ok(e.lineas.some((l) => l.tipo === 'texto' && l.texto === 'Revisé el brief: acción ✔'));
  assert.ok(e.lineas.some((l) => l.texto === 'Ejecuta: ffmpeg -i a b'));
  const c = L.llamadas.claude().at(-1);
  assert.equal(c.prompt, 'Haz el video: animación y señal ✔');
  assert.equal(path.basename(c.cwd), 'uno');
  assert.deepEqual(c.heredadas, [], 'no hereda la cuenta, el esfuerzo ni la conexión de otra sesión de Claude');
  for (const a of ['--strict-mcp-config', '.tamo/permisos.json', 'acceptEdits', 'claude-sonnet-5-5']) assert.ok(c.args.includes(a), a);
  assert.ok(!c.args.join(' ').includes('animación'), 'el texto nunca va en la línea de comandos');
});

test('responder continúa la misma conversación y conserva la bitácora', async () => {
  const sesion = L.llamadas.claude().at(-1).args.at(-1);
  const antes = (await ver('uno')).proyecto;
  assert.equal(antes.puedeResponder, true);
  assert.equal((await S.pedir('/api/responder', { id: 'uno', texto: 'Sí, continúa' })).codigo, 400, 'sin confirmar no se envía');
  assert.equal((await S.pedir('/api/responder', { id: 'uno', texto: '   ', confirmado: true })).codigo, 400);
  assert.equal((await S.pedir('/api/responder', { id: 'uno', texto: 'Sí, continúa', confirmado: true })).codigo, 202);
  const e = await termino('uno');
  const c = L.llamadas.claude().at(-1);
  assert.equal(c.args[c.args.indexOf('--resume') + 1], sesion);
  assert.ok(!c.args.includes('--session-id'));
  assert.equal(c.prompt, 'Sí, continúa');
  assert.equal(e.turno, 2);
  assert.ok(e.lineas.length > antes.lineas.length);
  assert.ok(e.lineas.some((l) => l.tipo === 'usuario' && l.texto === 'Sí, continúa'));
});

test('sin confirmación, o con un modelo desconocido, no se lanza nada', async () => {
  const antes = L.llamadas.claude().length;
  assert.equal((await producir('uno', { confirmado: false })).codigo, 400);
  assert.equal((await producir('uno', { confirmado: 'true' })).codigo, 400);
  assert.equal((await producir('uno', { modelo: 'otro & calc' })).codigo, 400);
  assert.equal((await producir('uno', { archivo: '../PROMPT.md' })).codigo, 400);
  assert.equal((await producir('no-existe')).codigo, 404);
  assert.equal(L.llamadas.claude().length, antes);
  assert.equal((await ver('uno')).activa, null, 'el lugar queda libre');
});

test('dos clics a la vez lanzan un solo agente, y Detener lo termina con todo lo que abrió', async () => {
  await guardar('lento', {}, 'LENTO');
  L.reiniciarLatidos();
  const antes = L.llamadas.claude().length;
  const r = await Promise.all([producir('lento'), producir('lento'), producir('lento')]);
  assert.deepEqual(r.map((x) => x.codigo).sort(), [202, 409, 409]);
  assert.equal((await producir('uno')).codigo, 409, 'tampoco desde otro proyecto');
  await hasta(async () => { const l = await L.late(); return l.agente && l.hijo; });
  assert.equal(L.llamadas.claude().length, antes + 1);
  assert.equal((await ver('uno')).activa.id, 'lento', 'se ve desde cualquier proyecto');
  assert.equal((await S.pedir('/api/responder', { id: 'uno', texto: 'hola', confirmado: true })).codigo, 409);

  const d = await S.pedir('/api/detener', {});
  assert.deepEqual(d.datos, { habia: true, detenido: true });
  assert.deepEqual(await L.late(), { agente: false, hijo: false });
  const { activa, proyecto } = await ver('lento');
  assert.equal(activa, null);
  assert.equal(proyecto.estado, 'detenida');

  await guardar('uno');
  assert.equal((await producir('uno')).codigo, 202, 'ya se puede producir otra vez');
  await termino('uno');
  assert.deepEqual((await S.pedir('/api/detener', {})).datos, { habia: false, detenido: true });
});

test('antes de gastar revisa lo que falta', async () => {
  const antes = L.llamadas.claude().length;
  const casos = [
    [{ audio: 'carpeta', carpetaAudio: path.join(L.lab, 'no existe') }, /sonidos.*No encontré/],
    [{ audio: 'carpeta', carpetaAudio: path.parse(L.lab).root }, /demasiado amplia/],
    [{ audio: 'carpeta', carpetaAudio: path.join(L.lab, 'casa') }, /demasiado amplia/],
    [{ tipo: 'video-motion', carpetaMaterial: '' }, /grabaciones.*Falta indicar/],
    [{ plataforma: 'codex' }, /terminal/],
  ];
  for (const [cambios, mensaje] of casos) {
    await guardar('revisa', cambios);
    const r = await producir('revisa');
    assert.equal(r.codigo, 412);
    assert.match(r.datos.error, /^No se empezó ni se gastó nada/);
    assert.match(r.datos.error, mensaje);
  }
  assert.equal(L.llamadas.claude().length, antes);
  await guardar('revisa', { audio: 'carpeta', carpetaAudio: '' });
  const l = (await S.pedir('/api/proyectos/revisa/listo')).datos;
  assert.deepEqual(l.errores, []);
  assert.match(l.avisos[0], /sin audio/);
});

test('sin sesión de Claude no empieza, y las conexiones dicen la verdad', async () => {
  const antes = L.llamadas.claude().length;
  const conexion = async () => (await S.pedir('/api/estado?forzar')).datos.herramientas.claude;
  const listo = async () => (await S.pedir('/api/proyectos/uno/listo')).datos;
  await guardar('uno');
  try {
    L.modo({ sinSesion: true });
    const r = await producir('uno');
    assert.equal(r.codigo, 412);
    assert.match(r.datos.error, /no tiene una sesión iniciada.*claude auth login/);
    assert.deepEqual([(await conexion()).ok, (await conexion()).sesion], [true, false], 'instalado no significa conectado');

    L.modo({ authRara: true });
    assert.equal((await conexion()).sesion, null, 'si no se puede comprobar, no se afirma');
    assert.deepEqual((await listo()).errores, []);
    assert.match((await listo()).avisos.join(' '), /No pude comprobar/);

    L.modo({ metodo: 'api_key' });
    assert.match((await listo()).avisos.join(' '), /llave de API: se cobra aparte/);
  } finally { L.modo({}); }
  assert.equal((await conexion()).sesion, true);
  assert.deepEqual((await listo()).avisos, []);
  assert.ok(!JSON.stringify((await S.pedir('/api/estado')).datos).includes('privado@'));
  assert.equal(L.llamadas.claude().length, antes, 'comprobarlo no usa la cuenta');
});

test('el catálogo de modelos se prepara para el agente y descarta nombres peligrosos', async () => {
  await guardar('con-ia', { tipo: 'ia' });
  assert.equal((await producir('con-ia')).codigo, 202);
  await termino('con-ia');
  const cat = path.join(L.proyectos, 'con-ia', '.tamo', 'modelos-ia');
  assert.deepEqual(fs.readdirSync(cat).sort(), ['INDICE.md', 'foto_uno.txt', 'video_uno.txt']);
  assert.equal(L.llamadas.higgsfield('generate').length, 0, 'preparar el catálogo no genera nada');
});

test('otra página no puede dar órdenes', async () => {
  const antes = L.llamadas.claude().length;
  const orden = { id: 'uno', archivo: 'PROMPT.md', modelo: 'claude-sonnet-5-5', esfuerzo: 'high', confirmado: true };
  assert.equal((await S.pedir('/api/ejecutar', orden, { Origin: 'https://malo.test' })).codigo, 403);
  assert.equal((await S.pedir('/api/ejecutar', orden, { Origin: 'http://localhost:3000' })).codigo, 403, 'ni otra app local');
  assert.equal((await S.pedir('/api/ejecutar', orden, { 'Content-Type': 'text/plain' })).codigo, 403);
  const conHost = (host) => new Promise((ok, mal) => http.get({ host: '127.0.0.1', port: S.puerto, path: '/api/proyectos', headers: { Host: host } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', mal));
  assert.equal(await conHost(`malo.test:${S.puerto}`), 403);
  assert.equal(await conHost(`localhost:${S.puerto}`), 200);
  assert.equal(L.llamadas.claude().length, antes);
});

test('al cerrar la app también se detiene el agente, y después se avisa que quedó interrumpido', async () => {
  await guardar('cierre', {}, 'LENTO');
  L.reiniciarLatidos();
  assert.equal((await producir('cierre')).codigo, 202);
  await hasta(async () => { const l = await L.late(); return l.agente && l.hijo; });
  await S.apagar();
  assert.deepEqual(await L.late(), { agente: false, hijo: false });
  S = await encender(L);
  const { activa, proyecto } = await ver('cierre');
  assert.equal(activa, null);
  assert.equal(proyecto.estado, 'interrumpida');
  assert.equal(proyecto.puedeResponder, true);
});
