// Antes de empezar: consejos y advertencias. Se abre sola la primera vez que alguien usa la app
// y queda disponible desde Inicio. Aquí también se elige con cuánto acceso empiezan los proyectos nuevos.

import { ir, avisar, guardarLocal, leerLocal, accesoPreferido } from '../main.js';
import { tarjetasAcceso, avisoCompleto } from './acceso.js';

const CONSEJOS = [
  ['Todo corre con tus cuentas', 'La app es gratis y nunca ve tus contraseñas. Producir usa tu plan de <b>Claude Code o Codex</b>; generar con IA usa tus créditos de <b>Higgsfield</b>. Antes de cada gasto ves un estimado con rango (no es un dato oficial) y tienes que confirmarlo.'],
  ['El esfuerzo pesa más que el modelo', 'Elegir el modelo más caro no garantiza un buen video. Lo que más cambia el resultado es el <b>esfuerzo</b> con el que lo pones a trabajar, y también es lo que más uso consume. Para empezar: Sonnet con esfuerzo alto.'],
  ['Guarda uso para corregir', 'Casi ningún video queda a la primera. Planea al menos <b>2 rondas</b>: encierras en pantalla lo que no te gustó, escribes el cambio y tu agente corrige solo eso. Con Claude se manda desde la app, sin abrir la terminal.'],
  ['El preview no es tu video final', 'El storyboard sirve para decidir orden, tiempos y texto <b>antes</b> de gastar. El movimiento real lo produce tu agente y tarda minutos: con Claude, la app te muestra cuánto falta (estimado) y los pasos que va cumpliendo.'],
  ['El audio hecho con IA suena genérico', 'La música y los efectos generados se repiten y suenan a plantilla. Lo que mejor funciona es apuntar a <b>tu carpeta de sonidos</b>: el agente la lee (nunca la modifica) y te propone la mezcla escena por escena.'],
  ['Una producción a la vez, y «Detener» sí detiene', 'Mientras Claude trabaja, la app se enfoca en esa producción y no deja empezar otra. Cerrar la ventana del navegador <b>no</b> lo detiene; el botón «Detener» sí, y en ese momento deja de usar tu cuenta.'],
];
const DESTINOS = ['inicio', 'nuevo', 'storyboard', 'revision', 'conexiones'];

export function render() {
  const visto = Boolean(leerLocal('tamo.bienvenida'));
  const acceso = accesoPreferido();
  return `
  <section class="bloque bienvenida ${visto ? '' : 'bienvenida--estreno'}">
    <p class="sobre mono">Antes de empezar</p>
    <h1>Seis cosas que conviene saber antes de tu primer video</h1>
    <p class="intro">TAMO CREATOR dirige; el video lo produce <b>tu propia cuenta</b>. Léelo una vez: te ahorra uso, tiempo y sorpresas.</p>
    <ol class="consejos">
      ${CONSEJOS.map(([titulo, texto], i) => `<li class="consejo" style="--i:${i}"><span class="mono">${String(i + 1).padStart(2, '0')}</span><h3>${titulo}</h3><p>${texto}</p></li>`).join('')}
    </ol>

    <h2>¿Cuánto acceso le das a tu agente?</h2>
    <p class="intro">Es la decisión que más cambia el resultado… y el riesgo. Elige con cuál empiezan tus proyectos nuevos; lo puedes cambiar en cada proyecto, en el paso «Cuenta, modelo y costo».</p>
    <div class="rejilla rejilla--accesos" id="bv-accesos">${tarjetasAcceso(acceso, (a) => `data-acceso="${a.id}"`)}</div>
    <div id="bv-aviso" ${acceso === 'completo' ? '' : 'hidden'}>${avisoCompleto('Tu agente')}</div>

    <footer class="bienvenida__pie">
      <p class="tenue">¿Todavía no instalas o no inicias sesión en Claude Code, Codex o Higgsfield? En <a class="enlace" href="#/conexiones">Cuentas</a> está el paso a paso.</p>
      <div class="fila">
        <button class="btn" id="bv-listo">${visto ? 'Guardar y volver' : 'Entendido, empezar'}</button>
      </div>
    </footer>
  </section>`;
}

export function montar(el, app) {
  let acceso = accesoPreferido();
  const cajas = el.querySelector('#bv-accesos');
  cajas.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-acceso]'); if (!b) return;
    acceso = b.dataset.acceso === 'completo' ? 'completo' : 'protegido';
    cajas.querySelectorAll('[data-acceso]').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
    el.querySelector('#bv-aviso').hidden = acceso !== 'completo';
  });
  el.querySelector('#bv-listo').addEventListener('click', () => {
    const primera = !leerLocal('tamo.bienvenida');
    guardarLocal('tamo.bienvenida', { visto: new Date().toISOString() });
    guardarLocal('tamo.acceso', acceso);
    // Un borrador que todavía no arranca toma la preferencia; los proyectos ya creados conservan la suya.
    if (!app.proyecto.id && !app.proyecto.tipo) { app.proyecto.acceso = acceso; app.guardarBorrador(); }
    const luego = new URLSearchParams(location.hash.split('?')[1] || '').get('luego');
    if (!primera) avisar(`Listo: tus proyectos nuevos empiezan con acceso ${acceso === 'completo' ? 'completo' : 'protegido'}.`);
    ir(DESTINOS.includes(luego) ? luego : 'inicio');
  });
}
