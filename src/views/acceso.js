// Nivel de acceso del agente: las mismas tarjetas y la misma advertencia en la bienvenida y en el asistente.
// Lo que de verdad se permite y se bloquea lo decide server/permisos.mjs; aquí solo se explica y se elige.

import { esc } from '../main.js';
import { ACCESOS } from '../data/opciones.js';

/** Tarjetas para elegir. `atributos(a)` devuelve los data-* que necesita cada pantalla. */
export const tarjetasAcceso = (actual, atributos) => ACCESOS.map((a) => `
  <button type="button" class="opcion acceso ${a.id === actual ? 'is-on' : ''}" ${atributos(a)} aria-pressed="${a.id === actual}">
    <span class="opcion__cuerpo">
      <i class="chip ${a.id === 'completo' ? 'chip--ojo' : ''}">${esc(a.etiqueta)}</i>
      <strong>${esc(a.titulo)}</strong>
      <span>${esc(a.resumen)}</span>
      <span class="acceso__par"><b>A favor</b><span>${esc(a.aFavor)}</span></span>
      <span class="acceso__par"><b>En contra</b><span>${esc(a.enContra)}</span></span>
    </span>
  </button>`).join('');

/** La contraparte del acceso completo, dicha sin rodeos. `quien` = «Claude» o «Codex». */
export const avisoCompleto = (quien = 'Claude') => `
  <div class="franco franco--ojo" role="note">
    <strong>Acceso completo: léelo antes de elegirlo</strong>
    <p>${esc(quien)} deja de pedirte permiso: puede usar cualquier programa, instalar lo que le falte, buscar en internet y crear, cambiar o borrar archivos <b>también fuera del proyecto</b>. Por eso suele resolver más cosas solo y entregar mejor resultado.</p>
    <p>La app mantiene sus bloqueos (tus carpetas de material y sonidos, gastar créditos de Higgsfield, publicar el video), pero en este modo <b>no se pueden garantizar al 100 %</b>: un comando hecho a propósito podría saltárselos. Úsalo solo si tienes respaldo de tus archivos importantes. Antes de cada producción te lo volvemos a preguntar.</p>
  </div>`;
