// Cuentas: iniciar y cerrar sesión en cada herramienta, con pasos claros. También muestra lo que viene con la app.
import { esc, api, avisar, copiar, repintar } from '../main.js';
import { SERVICIOS, htmlEntrar, montarEntrar } from './sesion.js';

const comando = (texto) => `<div class="cmd"><code>${esc(texto)}</code><button class="btn btn--mini btn--linea" data-copiar-texto="${esc(texto)}">Copiar</button></div>`;
const ESTADO = (h) => (!h?.ok ? ['No instalado', ''] : h.sesion === true ? ['Sesión iniciada', 'pill--ok'] : h.sesion === false ? ['Sin sesión', ''] : ['Sin comprobar', 'pill--medio']);
const botonSalir = (id) => `<button class="enlace enlace--malo" data-salir="${id}">Cerrar sesión</button>`;

function cuenta(id, h, extra = '') {
  const s = SERVICIOS[id];
  const [estado, clase] = ESTADO(h);
  let cuerpo;
  if (!h?.ok) cuerpo = `<p>Primero hay que instalarlo. Abre una terminal, copia este comando y espera a que termine:</p>${comando(s.instalar)}<p class="tenue">Después presiona «Volver a revisar» (abajo) y aquí podrás iniciar sesión.</p>`;
  else if (h.sesion === true) cuerpo = `<p>Lista para usarse en esta computadora.${extra}</p><div class="salir" data-salir-caja="${id}">${botonSalir(id)}</div>`;
  else cuerpo = htmlEntrar(id, h.sesion === null);
  return `<article class="conexion cuenta ${h?.sesion === true ? 'is-ok' : ''}">
    <header><h3>${s.nombre}</h3><span class="pill ${clase}"><i></i>${estado}</span></header>
    <p class="tenue">${s.para}</p>
    ${cuerpo}
  </article>`;
}

function herramienta({ titulo, ok, estado, cuerpo, pasos = [] }) {
  return `<article class="conexion ${ok ? 'is-ok' : ''}">
    <header><h3>${titulo}</h3><span class="pill ${ok ? 'pill--ok' : ''}"><i></i>${estado}</span></header>
    <p class="tenue">${cuerpo}</p>
    ${ok ? '' : pasos.map(comando).join('')}
  </article>`;
}

export function render(app) {
  const c = app.conexiones;
  if (!c) return '<section class="bloque"><h1>Cuentas</h1><p class="tenue">Revisando tus cuentas y herramientas…</p></section>';
  const h = c.herramientas || {};
  const hy = h.hyperframes || {};
  // Además del programa, cada agente necesita la skill que le explica cómo usarlo. Solo cuenta el agente que usas
  // (el que tiene sesión); si todavía no hay ninguno con sesión, los que estén instalados.
  const instalados = ['claude', 'codex'].filter((a) => h[a]?.ok);
  const enUso = instalados.filter((a) => h[a].sesion === true);
  const skill = { claude: hy.skillClaude, codex: hy.skillCodex };
  const faltaSkill = (enUso.length ? enUso : instalados).some((a) => !skill[a]) || (!hy.skillClaude && !hy.skillCodex);
  const agente = enUso.length > 0;
  const motores = hy.ok && !faltaSkill && h.ffmpeg?.ok;
  const creditos = h.higgsfield?.cuenta?.creditos;
  const paso = (ok, titulo, texto, opcional) => `<li class="${ok ? 'is-ok' : opcional ? 'is-opcional' : ''}"><b>${titulo}</b><span>${texto}</span><em class="mono">${ok ? 'Listo' : opcional ? 'Opcional' : 'Falta'}</em></li>`;
  return `
  <section class="bloque">
    <p class="sobre mono">Tus cuentas</p>
    <h1>Cuentas</h1>
    <p class="intro">TAMO CREATOR trabaja con <strong>tus propias cuentas</strong>. Inicia sesión una vez en cada herramienta que vayas a usar: la sesión se queda guardada en esta computadora hasta que la cierres. Tu contraseña se escribe solo en la página oficial de cada servicio: TAMO CREATOR nunca la ve, no cobra y no guarda llaves.</p>
    ${c.error ? '<p class="alerta">No hay respuesta del servidor local. Abre la app desde su acceso directo o con <code>npm run dev</code>.</p>' : ''}

    <ol class="necesitas" aria-label="Qué necesitas para producir">
      ${paso(agente, '1. Un agente con sesión', 'Claude Code o Codex: es quien hace el video. Basta con uno.')}
      ${paso(h.higgsfield?.sesion === true, '2. Higgsfield', 'Solo si tu video lleva tomas generadas con IA.', true)}
      ${paso(motores, '3. Hyperframes y FFmpeg', 'Exportan el video. Hyperframes viene con la app.')}
    </ol>

    <h2 class="sub">Agente: elige uno</h2>
    <div class="conexiones">
      ${cuenta('claude', h.claude, h.claude?.llave ? ' <span class="ojo-texto">Ojo: está usando una llave de API, que se cobra aparte de tu plan.</span>' : '')}
      ${cuenta('codex', h.codex)}
    </div>

    <h2 class="sub">IA generativa (opcional)</h2>
    <div class="conexiones">
      ${cuenta('higgsfield', h.higgsfield, creditos != null ? ` Tienes ${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(creditos)} créditos.` : '')}
    </div>

    <h2 class="sub">Para exportar (no necesitan cuenta)</h2>
    <div class="conexiones">
      ${herramienta({
        titulo: 'Hyperframes', ok: hy.ok && !faltaSkill, estado: !hy.ok ? 'No instalado' : faltaSkill ? 'Falta la skill' : esc(hy.detalle || 'Instalado'),
        cuerpo: 'Convierte composiciones HTML en video, siempre igual. Se instala con la app, pero cada agente también necesita su skill. Si falta algo, corre estos comandos en la carpeta de la app:',
        pasos: [...(hy.ok ? [] : ['npm install']), ...(faltaSkill ? ['npm run instalar-skills'] : [])],
      })}
      ${herramienta({
        titulo: 'FFmpeg', ok: h.ffmpeg?.ok, estado: h.ffmpeg?.ok ? esc(h.ffmpeg.detalle || 'Instalado') : 'No instalado',
        cuerpo: 'Une escenas, mezcla audio y exporta. Lo usan todos los flujos.',
        pasos: c.plataforma === 'win32' ? ['winget install Gyan.FFmpeg'] : c.plataforma === 'darwin' ? ['brew install ffmpeg'] : ['sudo apt install ffmpeg'],
      })}
    </div>
    <div class="fila"><button class="btn btn--linea" id="revisar">Volver a revisar</button><span class="mono tenue">Node ${esc(c.node || '')}</span></div>
  </section>`;
}

export function montar(el, app) {
  if (!app.conexiones) { app.cargarConexiones().then(repintar); return null; }
  // Los eventos van en la sección (se reemplaza al volver a dibujar), no en el contenedor de la página: así no se acumulan.
  const raiz = el.firstElementChild;
  const recargar = async () => { await app.cargarConexiones(true); repintar(); };
  const entrar = montarEntrar(raiz, { alTerminar: recargar });

  raiz.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b || b.closest('[data-entrar-caja]')) return; // eso lo atiende la caja de iniciar sesión
    if (b.dataset.copiarTexto) return copiar(b.dataset.copiarTexto);
    if (b.id === 'revisar') {
      b.disabled = true; b.textContent = 'Revisando…';
      await recargar(); return avisar('Cuentas revisadas.');
    }
    // Cerrar sesión: siempre se pide confirmar, explicando qué deja de funcionar.
    const caja = b.closest('[data-salir-caja]');
    if (!caja) return;
    const id = caja.dataset.salirCaja, s = SERVICIOS[id];
    if (b.dataset.salir) {
      caja.innerHTML = `<div class="confirma" role="group" aria-label="Confirmar cierre de sesión"><p><b>¿Cerrar la sesión de ${s.nombre} en esta computadora?</b> ${s.alSalir}</p>
        <div class="fila"><button class="btn btn--mini" data-salir-si="${id}">Sí, cerrar sesión</button><button class="btn btn--mini btn--linea" data-salir-no="${id}">No, dejarla abierta</button></div></div>`;
      return caja.querySelector('[data-salir-no]').focus();
    }
    if (b.dataset.salirNo) { caja.innerHTML = botonSalir(id); return caja.querySelector('button').focus(); }
    if (b.dataset.salirSi) {
      b.disabled = true; b.textContent = 'Cerrando sesión…';
      try { await api(`/api/cuentas/${id}/salir`, { confirmado: true }); avisar(`Listo: cerraste la sesión de ${s.nombre}.`); }
      catch (e) { avisar(e.message, true, 10000); }
      await recargar();
    }
  });
  return entrar.dejar;
}
