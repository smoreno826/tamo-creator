// Iniciar y cerrar sesión desde la app. Con programas falsos: no abre tu navegador ni toca tus cuentas.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearLaboratorio, encender, espera, hasta, PROYECTO } from './ayuda.mjs';

let L, S;
before(async () => { L = crearLaboratorio(); S = await encender(L); });
after(async () => { await S?.apagar(); await espera(300); L?.borrar(); });

const ver = async (id) => (await S.pedir(`/api/cuentas/${id}`)).datos;
const entrar = (id) => S.pedir(`/api/cuentas/${id}/entrar`, {});
const cancelar = (id) => S.pedir(`/api/cuentas/${id}/cancelar`, {});
const salir = (id, datos = { confirmado: true }) => S.pedir(`/api/cuentas/${id}/salir`, datos);
const hastaEstado = (id, estado) => hasta(async () => { const d = await ver(id); return d.inicio?.estado === estado && d; });
const estado = async (forzar) => (await S.pedir(`/api/estado${forzar ? '?forzar' : ''}`)).datos.herramientas;
const listo = async (id) => (await S.pedir(`/api/proyectos/${id}/listo`)).datos;
const guardar = (id, cambios = {}, prompt = 'Haz el video') => S.pedir(`/api/proyectos/${id}`, { proyecto: { ...PROYECTO, ...cambios }, archivos: { 'PROMPT.md': prompt } });

test('iniciar sesión: abre el programa oficial una sola vez, espera y comprueba que de verdad entraste', async () => {
  L.sesion('higgsfield', false);
  assert.equal((await estado(true)).higgsfield.sesion, false);
  assert.deepEqual(await ver('higgsfield'), { id: 'higgsfield', instalado: true, sesion: false, inicio: null });

  const r = await entrar('higgsfield');
  assert.equal(r.codigo, 202);
  assert.equal(r.datos.estado, 'esperando');
  const enlace = await hasta(async () => (await ver('higgsfield')).inicio.enlace);
  assert.ok(enlace.startsWith('https://clerk.higgsfield.ai/oauth/authorize'), enlace);
  assert.equal((await entrar('higgsfield')).datos.estado, 'esperando', 'un segundo clic no abre otro navegador');
  assert.equal(L.llamadas.higgsfield('auth', 'login').length, 1);

  L.aprobar('higgsfield');
  const d = await hastaEstado('higgsfield', 'listo');
  assert.equal(d.sesion, true);
  assert.equal((await estado()).higgsfield.sesion, true, 'el resto de la app se entera sin esperar');
  assert.equal(L.llamadas.higgsfield('generate').length, 0, 'iniciar sesión no genera nada');
});

test('Claude: no muestra su enlace, no hereda otra sesión de Claude y Cancelar cierra el programa de verdad', async () => {
  L.sesion('claude', false);
  assert.equal((await entrar('claude')).codigo, 202);
  const llamada = await hasta(() => L.llamadas.cuentas('claude', 'auth', 'login')[0]);
  assert.deepEqual(llamada.heredadas, [], 'no usa la cuenta ni la conexión de otra sesión de Claude');
  assert.ok(await L.esperandoSesion('claude'));
  assert.equal((await ver('claude')).inicio.enlace, null, 'su enlace es para pegar un código: no se ofrece');

  assert.deepEqual((await cancelar('claude')).datos, { cancelado: true });
  assert.equal(await L.esperandoSesion('claude'), false, 'el programa ya no está esperando');
  const d = await ver('claude');
  assert.equal(d.inicio.estado, 'cancelado');
  assert.equal(d.sesion, false);
  assert.deepEqual((await cancelar('claude')).datos, { cancelado: false }, 'no había nada que cancelar');
});

test('si no se completa, se dice por qué; al reintentar, entra', async () => {
  L.sesion('codex', false);
  assert.equal((await estado(true)).codex.sesion, false, 'Codex también dice si tiene sesión');
  await entrar('codex');
  const enlace = await hasta(async () => (await ver('codex')).inicio.enlace);
  assert.ok(enlace.startsWith('https://auth.openai.com/oauth/authorize'), enlace);
  L.aprobar('codex', 'rechazar');
  const fallo = await hastaEstado('codex', 'fallo');
  assert.match(fallo.inicio.mensaje, /access denied/);
  assert.equal(fallo.sesion, false);

  assert.equal((await entrar('codex')).datos.estado, 'esperando');
  await hasta(() => L.esperandoSesion('codex'));
  L.aprobar('codex');
  assert.equal((await hastaEstado('codex', 'listo')).sesion, true);
});

test('cerrar sesión pide confirmación, no usa otra sesión de Claude y se comprueba', async () => {
  L.sesion('codex', true);
  assert.equal((await salir('codex', {})).codigo, 400, 'sin confirmar no se cierra');
  assert.equal(L.llamadas.cuentas('codex', 'logout').length, 0);
  const r = await salir('codex');
  assert.equal(r.codigo, 200);
  assert.equal(r.datos.sesion, false);
  assert.equal((await ver('codex')).sesion, false);
  assert.equal((await estado()).codex.sesion, false, 'el resto de la app se entera sin esperar');

  L.sesion('claude', true);
  assert.equal((await salir('claude')).datos.sesion, false);
  assert.deepEqual(L.llamadas.cuentas('claude', 'auth', 'logout')[0].heredadas, []);
  L.sesion('claude', true);
});

test('no se cambia ni se cierra la sesión de Claude mientras produce', async () => {
  L.sesion('claude', true);
  await guardar('lento', {}, 'LENTO');
  assert.equal((await S.pedir('/api/ejecutar', { id: 'lento', archivo: 'PROMPT.md', modelo: 'claude-sonnet-5-5', esfuerzo: 'high', confirmado: true })).codigo, 202);
  await hasta(async () => (await L.late()).agente);
  const antes = L.llamadas.cuentas('claude').length;
  const r = await salir('claude');
  assert.equal(r.codigo, 409);
  assert.match(r.datos.error, /detenla/);
  assert.equal((await entrar('claude')).codigo, 409);
  assert.equal(L.llamadas.cuentas('claude').length, antes, 'ni siquiera se abrió el programa');
  assert.equal((await S.pedir('/api/detener', {})).datos.habia, true);
  assert.deepEqual(await L.late(), { agente: false, hijo: false });
});

test('Higgsfield sin internet no se confunde con «sin sesión», y nunca se ofrece un enlace de otro sitio', async () => {
  await guardar('con-ia', { tipo: 'ia' });
  L.sesion('higgsfield', true);
  try {
    L.modo({ sinRed: true });
    assert.equal((await estado(true)).higgsfield.sesion, null, 'si no se puede comprobar, no se afirma');
    const l = await listo('con-ia');
    assert.match(l.errores.join(' '), /No pude comprobar tu cuenta de Higgsfield/);
    assert.deepEqual(l.faltaSesion, [], 'no se pide iniciar sesión si quizá ya la tienes');

    L.modo({});
    L.sesion('higgsfield', false);
    assert.deepEqual((await listo('con-ia')).faltaSesion, ['higgsfield'], 'la pantalla ofrece iniciar sesión ahí mismo');

    L.modo({ enlaceRaro: true });
    await entrar('higgsfield');
    await hasta(() => L.esperandoSesion('higgsfield'));
    await espera(300);
    assert.equal((await ver('higgsfield')).inicio.enlace, null);
    assert.deepEqual((await cancelar('higgsfield')).datos, { cancelado: true });
  } finally { L.modo({}); L.sesion('higgsfield', true); }
});

test('solo herramientas conocidas, y otra página no puede iniciar ni cerrar sesiones', async () => {
  for (const id of ['otra', 'constructor']) {
    assert.equal((await S.pedir(`/api/cuentas/${id}`)).codigo, 404);
    assert.equal((await entrar(id)).codigo, 404);
    assert.equal((await salir(id)).codigo, 404);
  }
  const antes = L.llamadas.cuentas('codex').length;
  assert.equal((await S.pedir('/api/cuentas/codex/entrar', {}, { Origin: 'https://malo.test' })).codigo, 403);
  assert.equal((await S.pedir('/api/cuentas/codex/salir', { confirmado: true }, { Origin: 'http://localhost:3000' })).codigo, 403);
  assert.equal((await S.pedir('/api/cuentas/codex/salir', { confirmado: true }, { 'Content-Type': 'text/plain' })).codigo, 403);
  assert.equal(L.llamadas.cuentas('codex').length, antes);
});
