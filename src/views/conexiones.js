import { esc, copiar, repintar, avisar } from '../main.js';

const cmd = (c) => `<div class="cmd"><code>${esc(c)}</code><button class="btn btn--mini btn--linea" data-copiar="${esc(c)}">Copiar</button></div>`;

function tarjeta({ titulo, ok, estado, cuerpo, pasos = [] }) {
  return `<article class="conexion ${ok ? 'is-ok' : ''}">
    <header><h3>${titulo}</h3><span class="pill ${ok ? 'pill--ok' : ''}"><i></i>${estado}</span></header>
    <p>${cuerpo}</p>
    ${ok ? '' : pasos.map(cmd).join('')}
  </article>`;
}

export function render(app) {
  const c = app.conexiones;
  if (!c) return '<section class="bloque"><h1>Conexiones</h1><p class="tenue">Revisando qué tienes instalado…</p></section>';
  const h = c.herramientas || {};
  const cuenta = h.higgsfield?.cuenta;
  const hy = h.hyperframes || {};
  // Además del programa, cada agente necesita la skill que le explica cómo usarlo.
  const faltaSkill = (h.claude?.ok && !hy.skillClaude) || (h.codex?.ok && !hy.skillCodex) || (!hy.skillClaude && !hy.skillCodex);
  return `
  <section class="bloque">
    <p class="sobre mono">Tus cuentas</p>
    <h1>Conexiones</h1>
    <p class="intro">TAMO CREATOR no tiene cuenta propia, no cobra y no guarda contraseñas ni llaves. Usa las herramientas donde <strong>tú</strong> ya iniciaste sesión en esta computadora. Lo que se gasta, se gasta de tu plan, y siempre te lo decimos antes.</p>
    ${c.error ? '<p class="alerta">No hay respuesta del servidor local. Abre la app con <code>npm run dev</code>.</p>' : ''}

    <h2 class="sub">Agente (necesitas al menos uno)</h2>
    <div class="conexiones">
      ${tarjeta({
        titulo: 'Claude Code', ok: h.claude?.ok && h.claude.sesion !== false,
        estado: !h.claude?.ok ? 'No instalado' : h.claude.sesion === false ? 'Instalado, sin sesión' : `${esc(h.claude.detalle)} · ${h.claude.sesion ? 'sesión activa' : 'sesión sin comprobar'}`,
        cuerpo: 'Puede animar por su cuenta o usar Hyperframes. Usa tu suscripción o tu llave de API. Necesita su propia sesión, aunque ya hayas entrado en la app de Claude.',
        pasos: [...(h.claude?.ok ? [] : ['npm install -g @anthropic-ai/claude-code']), 'claude auth login'],
      })}
      ${tarjeta({
        titulo: 'Codex', ok: h.codex?.ok, estado: h.codex?.ok ? `${esc(h.codex.detalle)} · sesión sin comprobar` : 'No instalado',
        cuerpo: 'Con Codex los motion graphics se hacen siempre con Hyperframes. Usa tu plan de ChatGPT o tu llave de API.',
        pasos: ['npm install -g @openai/codex', 'codex'],
      })}
    </div>

    <h2 class="sub">IA generativa (opcional)</h2>
    <div class="conexiones">
      ${tarjeta({
        titulo: 'Higgsfield', ok: h.higgsfield?.sesion,
        estado: h.higgsfield?.sesion ? `Sesión activa${cuenta?.creditos != null ? ` · ${cuenta.creditos} créditos` : ''}` : h.higgsfield?.ok ? 'Instalado, sin sesión' : 'No instalado',
        cuerpo: 'Solo hace falta si tu video lleva tomas generadas. Cada generación cuesta créditos de tu cuenta: verás el costo antes de confirmar.',
        pasos: h.higgsfield?.ok ? ['higgsfield auth login'] : ['npm install -g @higgsfield/cli', 'higgsfield auth login'],
      })}
    </div>

    <h2 class="sub">Motores de render</h2>
    <div class="conexiones">
      ${tarjeta({
        titulo: 'Hyperframes', ok: hy.ok && !faltaSkill, estado: !hy.ok ? 'No instalado' : faltaSkill ? 'Falta la skill' : esc(hy.detalle),
        cuerpo: 'Convierte composiciones HTML en video, siempre igual. Se instala con la app, pero cada agente también necesita su skill. Es obligatorio con Codex y opcional con Claude. Si falta algo, corre estos comandos en la carpeta de la app:',
        pasos: [...(hy.ok ? [] : ['npm install']), ...(faltaSkill ? ['npm run instalar-skills'] : [])],
      })}
      ${tarjeta({
        titulo: 'FFmpeg', ok: h.ffmpeg?.ok, estado: h.ffmpeg?.ok ? esc(h.ffmpeg.detalle) : 'No instalado',
        cuerpo: 'Une escenas, mezcla audio y exporta. Lo usan todos los flujos.',
        pasos: c.plataforma === 'win32' ? ['winget install Gyan.FFmpeg'] : c.plataforma === 'darwin' ? ['brew install ffmpeg'] : ['sudo apt install ffmpeg'],
      })}
    </div>
    <div class="fila"><button class="btn btn--linea" id="revisar">Volver a revisar</button><span class="mono tenue">Node ${esc(c.node || '')}</span></div>
  </section>`;
}

export function montar(el, app) {
  if (!app.conexiones) app.cargarConexiones().then(repintar);
  el.querySelectorAll('[data-copiar]').forEach((b) => b.addEventListener('click', () => copiar(b.dataset.copiar)));
  el.querySelector('#revisar')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true; e.currentTarget.textContent = 'Revisando…';
    await app.cargarConexiones(true); avisar('Conexiones actualizadas.'); repintar();
  });
}
