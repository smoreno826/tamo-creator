// Iniciar sesión en una herramienta, con pasos claros. Se usa en Cuentas y donde haga falta (por ejemplo, antes de producir).
import { esc, api, avisar, copiar } from '../main.js';

export const SERVICIOS = {
  claude: {
    nombre: 'Claude Code', cuenta: 'tu cuenta de Claude', terminal: 'claude auth login', instalar: 'npm install -g @anthropic-ai/claude-code',
    para: 'Es quien hace tu video, con tu suscripción de Claude o tu llave de API. Necesita su propia sesión, aunque ya uses la app de Claude.',
    alSalir: 'TAMO CREATOR ya no podrá producir con Claude hasta que vuelvas a entrar, y Claude Code también quedará sin sesión en la terminal. La app de Claude de escritorio tiene su propia sesión y no se cierra.',
  },
  codex: {
    nombre: 'Codex', cuenta: 'tu cuenta de ChatGPT', terminal: 'codex login', instalar: 'npm install -g @openai/codex',
    para: 'Hace tu video con tu plan de ChatGPT. Con Codex, los motion graphics siempre se hacen con Hyperframes.',
    alSalir: 'Codex quedará sin sesión en esta computadora, también en la terminal, hasta que vuelvas a entrar.',
  },
  higgsfield: {
    nombre: 'Higgsfield', cuenta: 'tu cuenta de Higgsfield', terminal: 'higgsfield auth login', instalar: 'npm install -g @higgsfield/cli',
    para: 'Solo hace falta si tu video lleva tomas generadas con IA. Cada generación usa créditos de tu cuenta, y siempre verás el costo antes de aprobarla.',
    alSalir: 'TAMO CREATOR ya no podrá consultar costos ni generar con Higgsfield hasta que vuelvas a entrar.',
  },
};

const tiempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const comando = (texto) => `<div class="cmd"><code>${esc(texto)}</code><button class="btn btn--mini btn--linea" data-copiar-texto="${esc(texto)}">Copiar</button></div>`;
const yaInicie = (id) => `<button class="enlace" data-revisar-sesion="${id}">Ya inicié sesión</button>`;
const enlace = (url) => `¿No se abrió? <a class="enlace" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abre aquí la página para iniciar sesión</a>`;

/** Caja para iniciar sesión. `sinComprobar`: no se pudo saber si ya hay sesión. */
export function htmlEntrar(id, sinComprobar = false) {
  const s = SERVICIOS[id];
  return `<div class="entrar" data-entrar-caja="${id}">
    ${sinComprobar ? '<p class="ojo">No pude comprobar si ya tienes sesión. Si ya la iniciaste, presiona «Ya inicié sesión».</p>' : ''}
    <ol class="pasos-sesion">
      <li><span>Presiona <b>Iniciar sesión en ${s.nombre}</b>.</span></li>
      <li><span>En tu navegador se abre la página de ${s.nombre}: entra con ${s.cuenta} y acepta.</span></li>
      <li><span>Vuelve aquí. TAMO CREATOR lo detecta solo.</span></li>
    </ol>
    <div class="fila"><button class="btn" data-entrar="${id}">Iniciar sesión en ${s.nombre}</button>${yaInicie(id)}</div>
    <p class="tenue">Tu contraseña se escribe solo en la página oficial: TAMO CREATOR nunca la ve.</p>
  </div>`;
}

/**
 * Activa las cajas para iniciar sesión que haya dentro de `raiz`. `alTerminar(id)` se llama cuando ya hay sesión.
 * Devuelve `retomar()` (para llamarlo cada vez que se dibujen cajas nuevas) y `dejar()` (al salir de la pantalla).
 */
export function montarEntrar(raiz, { alTerminar }) {
  let vivo = true;
  const relojes = new Map();
  const esperados = new Set(); // inicios que se vieron esperando en esta pantalla
  const terminados = new Set(); // ya se avisó que hay sesión: no se repite

  function pintar(id, inicio) {
    const caja = raiz.querySelector(`[data-entrar-caja="${id}"]`);
    if (!caja) return;
    const s = SERVICIOS[id];
    if (!inicio || inicio.estado === 'cancelado') { caja.outerHTML = htmlEntrar(id); return; }
    if (inicio.estado === 'esperando') {
      // Si ya se está mostrando, solo se actualizan el tiempo y el enlace: así no se cierra lo que abriste ni se mueve el botón.
      if (caja.dataset.esperando) {
        caja.querySelector('[data-reloj]').textContent = tiempo(inicio.segundos);
        const p = caja.querySelector('[data-enlace]');
        if (inicio.enlace && p.hidden) { p.innerHTML = enlace(inicio.enlace); p.hidden = false; }
        return;
      }
      caja.dataset.esperando = '1';
      caja.innerHTML = `
        <p class="esperando" role="status"><i aria-hidden="true"></i><b>Esperando a que termines en tu navegador…</b> <span class="mono tenue" data-reloj>${tiempo(inicio.segundos)}</span></p>
        <p>Tu navegador debería mostrar la página de ${s.nombre}. Entra con ${s.cuenta} y acepta. Al terminar, esta pantalla se actualiza sola.</p>
        <p data-enlace ${inicio.enlace ? '' : 'hidden'}>${inicio.enlace ? enlace(inicio.enlace) : ''}</p>
        <details class="plegable"><summary>¿No se abrió nada o algo falló?</summary><p class="tenue">Presiona «Cancelar» e inicia sesión desde una terminal con este comando. Cuando termines, presiona «Ya inicié sesión».</p>${comando(s.terminal)}</details>
        <div class="fila"><button class="btn btn--linea btn--mini" data-cancelar-entrar="${id}">Cancelar</button></div>`;
      return;
    }
    delete caja.dataset.esperando;
    caja.innerHTML = `
      <p class="alerta">${inicio.estado === 'vencido' ? 'Se acabó el tiempo' : 'No se pudo iniciar sesión'}${inicio.mensaje ? `: ${esc(inicio.mensaje)}` : '.'}</p>
      <div class="fila"><button class="btn" data-entrar="${id}">Intentar de nuevo</button>${yaInicie(id)}</div>
      <p class="tenue">También puedes iniciarla desde una terminal con este comando y luego presionar «Ya inicié sesión»:</p>${comando(s.terminal)}`;
  }

  /** Ya hay sesión: se avisa una sola vez y la pantalla se actualiza. */
  function listo(id) {
    if (terminados.has(id)) return;
    terminados.add(id);
    if (esperados.has(id)) avisar(`Listo: ya tienes sesión en ${SERVICIOS[id].nombre}.`);
    alTerminar(id);
  }

  /** Pregunta cómo va. `soloSiEspera`: al retomar, no se muestran fallas viejas, solo un inicio que siga abierto. */
  async function seguir(id, soloSiEspera = false) {
    clearTimeout(relojes.get(id));
    if (!vivo) return;
    let d = null;
    try { d = await api(`/api/cuentas/${id}`); } catch { /* el servidor no respondió: se vuelve a intentar */ }
    if (!vivo) return;
    if (d) {
      const espera = d.inicio?.estado === 'esperando';
      if (d.sesion === true && !espera) return listo(id);
      if (espera) { esperados.add(id); terminados.delete(id); }
      if (d.inicio && (espera || !soloSiEspera)) pintar(id, d.inicio);
      if (!espera) return;
    }
    relojes.set(id, setTimeout(() => seguir(id), 2000));
  }

  raiz.addEventListener('click', async (ev) => {
    const copia = ev.target.closest('[data-entrar-caja] [data-copiar-texto]');
    if (copia) return copiar(copia.dataset.copiarTexto);
    const b = ev.target.closest('[data-entrar], [data-cancelar-entrar], [data-revisar-sesion]');
    if (!b) return;
    const id = b.dataset.entrar || b.dataset.cancelarEntrar || b.dataset.revisarSesion;
    const nombre = SERVICIOS[id].nombre;
    const antes = b.textContent;
    b.disabled = true;
    if (b.dataset.revisarSesion) { // por ejemplo, si entraste desde la terminal
      b.textContent = 'Revisando…';
      let d = null;
      try { d = await api(`/api/cuentas/${id}`); } catch { /* se avisa abajo */ }
      if (d?.sesion === true) { esperados.add(id); terminados.delete(id); return listo(id); }
      if (b.isConnected) { b.disabled = false; b.textContent = antes; }
      return avisar(!d ? 'No hay respuesta del servidor local.' : d.sesion === false ? `Todavía no encuentro tu sesión de ${nombre}.` : `No pude comprobar tu sesión de ${nombre}. Inténtalo de nuevo en un momento.`, true, 7000);
    }
    if (b.dataset.cancelarEntrar) {
      b.textContent = 'Cancelando…';
      try { await api(`/api/cuentas/${id}/cancelar`, {}); } catch (e) { avisar(e.message, true); }
      return seguir(id);
    }
    b.textContent = 'Abriendo tu navegador…';
    try { const inicio = await api(`/api/cuentas/${id}/entrar`, {}); esperados.add(id); terminados.delete(id); pintar(id, inicio); seguir(id); }
    catch (e) { avisar(e.message, true, 8000); if (b.isConnected) { b.disabled = false; b.textContent = antes; } }
  });

  // Si ya había un inicio de sesión abierto (por ejemplo, al recargar la página), se retoma.
  const retomar = () => raiz.querySelectorAll('[data-entrar-caja]').forEach((c) => seguir(c.dataset.entrarCaja, true));
  retomar();
  return { retomar, dejar: () => { vivo = false; relojes.forEach(clearTimeout); } };
}
