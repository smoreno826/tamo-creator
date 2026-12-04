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
  assert.deepEqual(c.heredadas, ['CLAUDE_CODE_ENABLE_TODO_TOOLS'], 'no hereda la cuenta, el esfuerzo ni la conexión de otra sesión de Claude; solo se le pide llevar su lista de pasos');
  assert.equal(e.acceso, 'protegido');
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

test('la lista de pasos de Claude se vuelve el avance, en sus dos formatos', async () => {
  await guardar('pasos', {}, 'PASOS-LISTA');
  assert.equal((await producir('pasos', { estimado: { min: 3, max: 8 } })).codigo, 202);
  let e = await termino('pasos');
  assert.deepEqual(e.pasos, [
    { id: 't1', texto: 'Leer el brief', activo: 'Leyendo el brief', estado: 'completed' },
    { id: 't2', texto: 'Construir las escenas', activo: 'Construyendo las escenas', estado: 'in_progress' },
    { id: 't3', texto: 'Renderizar', activo: 'Renderizar', estado: 'pending' },
  ]);
  assert.deepEqual(e.estimado, { min: 3, max: 8 });
  assert.ok(!e.lineas.some((l) => /TodoWrite/.test(l.texto)), 'la lista se ve como avance, no en la bitácora');

  // Al responderle sigue siendo la misma lista, y un estimado sin sentido no se guarda.
  assert.equal((await S.pedir('/api/responder', { id: 'pasos', texto: 'Continúa', confirmado: true, estimado: { min: 9, max: 2 } })).codigo, 202);
  e = await termino('pasos');
  assert.equal(e.turno, 2);
  assert.deepEqual(e.pasos.map((p) => p.id), ['t1', 't2', 't3']);
  assert.equal(e.estimado, null);

  await guardar('tareas', {}, 'PASOS-TAREAS');
  assert.equal((await producir('tareas')).codigo, 202);
  e = await termino('tareas');
  assert.deepEqual(e.pasos, [
    { id: '1', texto: 'Leer el brief', activo: 'Leyendo el brief', estado: 'completed' },
    { id: '2', texto: 'Construir las escenas', activo: 'Construyendo', estado: 'in_progress' },
    { id: '3', texto: 'Renderizar', activo: 'Renderizar', estado: 'pending' },
  ], 'el número de cada tarea llega en su resultado; la que falló al crearse no cuenta');
  assert.deepEqual([e.fase, e.faseMax, e.escritos], ['render', 5, 1], 'y lo que hace dice en qué fase va');
  assert.ok(!e.lineas.some((l) => /Task(Create|Update)/.test(l.texto)));
});

test('el acceso completo se confirma aparte y no afloja los bloqueos', async () => {
  const antes = L.llamadas.claude().length;
  const sonidos = path.join(L.lab, 'sonidos');
  fs.mkdirSync(sonidos, { recursive: true });
  await guardar('amplio', { acceso: 'completo', audio: 'carpeta', carpetaAudio: sonidos });
  const listo = (await S.pedir('/api/proyectos/amplio/listo')).datos;
  assert.deepEqual(listo.errores, []);
  assert.equal(listo.acceso, 'completo');
  assert.match(listo.ojo, /no se puede garantizar/, 'dice el límite antes de producir');
  assert.equal((await producir('amplio')).codigo, 409, 'si la página no dice que lo mostró, no se lanza');
  assert.equal(L.llamadas.claude().length, antes);

  assert.equal((await producir('amplio', { acceso: 'completo' })).codigo, 202);
  let e = await termino('amplio');
  assert.equal(e.acceso, 'completo');
  let c = L.llamadas.claude().at(-1);
  assert.ok(c.args.includes('bypassPermissions') && !c.args.includes('acceptEdits'));
  const { allow, deny } = JSON.parse(fs.readFileSync(path.join(L.proyectos, 'amplio', '.tamo', 'permisos.json'), 'utf8')).permissions;
  assert.ok(deny.includes('Bash(*higgsfield*)'), 'los comandos de Higgsfield siguen bloqueados');
  assert.ok(deny.some((r) => /^Edit\(.*proyecto\.json\)$/.test(r)));
  assert.ok(allow.some((r) => /^Read\(.*sonidos\/\*\*\)$/.test(r)) && deny.some((r) => /^Edit\(.*sonidos\/\*\*\)$/.test(r)), 'tus carpetas siguen en solo lectura');

  // Bajar de nivel es inmediato: lo que siga de esa conversación ya va protegido. Subirlo pide volver a confirmar.
  await guardar('amplio', { acceso: 'protegido' });
  assert.equal((await producir('amplio', { acceso: 'completo' })).codigo, 409);
  assert.equal((await S.pedir('/api/responder', { id: 'amplio', texto: 'Sigue', confirmado: true })).codigo, 202);
  e = await termino('amplio');
  assert.equal(e.acceso, 'protegido');
  c = L.llamadas.claude().at(-1);
  assert.ok(c.args.includes('acceptEdits') && !c.args.includes('bypassPermissions'));
});

test('las correcciones se mandan desde la app, sin pasar por la terminal', async () => {
  await S.pedir('/api/proyectos/corrige', { proyecto: PROYECTO, archivos: { 'PROMPT.md': 'Haz el video', 'CORRECCIONES-v01.md': '# Correcciones de v01.mp4\n\nCambia el título ✔' } });
  const antes = L.llamadas.claude().length;
  assert.equal((await producir('corrige', { archivo: 'CORRECCIONES-v09.md' })).codigo, 404, 'un archivo que no existe no lanza nada');
  assert.equal((await ver('corrige')).activa, null);
  assert.equal(L.llamadas.claude().length, antes);
  assert.equal((await producir('corrige', { archivo: 'CORRECCIONES-v01.md', estimado: { min: 1, max: 4 } })).codigo, 202);
  const e = await termino('corrige');
  assert.equal(e.archivo, 'CORRECCIONES-v01.md');
  assert.deepEqual(e.estimado, { min: 1, max: 4 });
  assert.equal(L.llamadas.claude().at(-1).prompt, '# Correcciones de v01.mp4\n\nCambia el título ✔');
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
    assert.match(r.datos.error, /No se empezó ni se gastó nada.*no tiene una sesión iniciada/);
    assert.deepEqual((await listo()).faltaSesion, ['claude'], 'la pantalla ofrece iniciar sesión ahí mismo');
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
