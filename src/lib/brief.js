// Convierte las respuestas del asistente en documentos que un agente (Claude Code o Codex) puede seguir.
import { TIPOS, FORMATOS, ESTILOS, AUDIO, PLATAFORMAS, ESFUERZOS, MOTORES, ACCESOS } from '../data/opciones.js';
import { direccionDe, ESTILO_PROPIO } from '../data/estilos.js';
import { escenasPara } from './estimador.js';
import { NOMBRE_REFERENCIA } from './referencias.js';

export const slug = (t) => (t || 'video').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'video';
export const tc = (s, fps = 30) => {
  const m = Math.floor(s / 60), seg = Math.floor(s % 60), f = Math.round((s % 1) * fps);
  return `${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}:${String(Math.min(f, fps - 1)).padStart(2, '0')}`;
};
const de = (lista, id) => lista.find((x) => x.id === id);
const necesita = (p, que) => Boolean(de(TIPOS, p.tipo)?.necesita.includes(que));
const limpia = (ruta) => String(ruta || '').trim().replace(/^"(.*)"$/, '$1'); // Windows copia las rutas entre comillas
const completo = (p) => p.acceso === 'completo';
/** Cuadros de la muestra del estilo que la app copia a la carpeta del proyecto (ver server/index.mjs). */
export const referenciaEstilo = (id) => `referencias/estilo-${id}.jpg`;

function seccionEstilo(p, estilo) {
  if (!estilo) return '';
  const ia = necesita(p, 'higgsfield') ? `
### Base para la IA generativa
Si propones generaciones, parte de estos prompts para que todo tenga el mismo look. Adáptalos a cada escena y escríbelos en inglés.
- **Imágenes:** ${estilo.imagen}
- **Video:** ${estilo.video}
` : '';
  return `## Dirección de estilo: ${estilo.titulo}
${direccionDe(estilo)}
- **Referencia:** \`${referenciaEstilo(estilo.id)}\` tiene seis cuadros de la muestra animada que eligió el usuario. Ábrela antes de diseñar: marca el ritmo y el acabado. Es una guía, no una plantilla para copiar.
${ia}
`;
}

/** Las referencias que subió el usuario y que de verdad se pueden usar. */
const referenciasDe = (p) => (Array.isArray(p.referenciasPropias) ? p.referenciasPropias : []).filter((r) => NOMBRE_REFERENCIA.test(r?.archivo || ''));
const propia = (p) => p.estilo === ESTILO_PROPIO.id;

/** «Tu propia referencia»: el agente analiza lo que subió el usuario y escribe la dirección de arte (REFERENCIA.md). */
function seccionPropia(p) {
  const refs = referenciasDe(p);
  const linea = (r) => {
    const nombre = String(r.nombre || 'sin nombre').replace(/[`|]/g, "'");
    if (r.tipo !== 'video') return `- \`referencias/${r.archivo}\`: la imagen «${nombre}».`;
    const cuadros = Array.isArray(r.cuadros) && r.cuadros.length ? ` (segundos ${r.cuadros.join(', ')})` : '';
    const ritmo = Number.isFinite(r.cortes) && r.duracion > 0
      ? ` Cambia de plano unas ${r.cortes} ${r.cortes === 1 ? 'vez' : 'veces'}: un corte cada ${(r.duracion / (r.cortes + 1)).toFixed(1)} s, más o menos (lo midió la app; es aproximado).`
      : '';
    return `- \`referencias/${r.archivo}\`: seis cuadros del video «${nombre}» (${r.duracion} s), en orden de izquierda a derecha y de arriba abajo${cuadros}.${ritmo}`;
  };
  const video = refs.some((r) => r.tipo === 'video');
  const ia = necesita(p, 'higgsfield') ? '\n- Si propones generaciones con IA, describe el look con palabras en tus prompts (en inglés). No uses los archivos de referencia como imagen de entrada.' : '';
  return `## Dirección de estilo: la referencia del usuario
El usuario no eligió un estilo de la base: subió su propia referencia y quiere que su video se parezca a ella.
${refs.map(linea).join('\n') || '- _No hay archivos de referencia: pregunta al usuario antes de diseñar._'}
${p.notaReferencia?.trim() ? `- **Lo que quiere tomar de ahí:** ${p.notaReferencia.trim().replace(/\s+/g, ' ')}\n` : ''}
Antes de diseñar, abre cada archivo y escribe \`REFERENCIA.md\` (si ya existe, revísalo y corrígelo) con:
1. **Paleta:** de 3 a 5 colores en hex y para qué se usa cada uno.
2. **Tipografía:** cómo se ve (serif o sans, condensada, peso, mayúsculas, tamaño) y la fuente disponible más parecida.
3. **Composición:** retícula, márgenes, dónde va el texto y cuánto aire hay.
4. **Textura y luz:** plano o con volumen, grano, sombras, degradados.
5. **Movimiento y ritmo:** lo que se deduce de los cuadros${video ? ' y de los cortes' : ''}. ${video ? 'De un video solo tienes cuadros sueltos: el movimiento entre ellos lo propones tú.' : 'De una imagen fija, propón un movimiento que le quede.'}
6. **Qué evitar** para no salirte del estilo.

Usa esa dirección en todo el video. Es una guía, no material para copiar: no reproduzcas logotipos, personajes, fotos ni textos de la referencia, y no la metas dentro del video.${ia}

`;
}

/** Storyboard inicial, armado con una plantilla local (no gasta uso de ninguna cuenta). */
export function storyboardBase(p) {
  const n = escenasPara(p.duracion);
  const dur = Math.round((p.duracion / n) * 10) / 10;
  const mensaje = p.mensaje?.trim() || 'tu mensaje principal';
  const papeles = ['Gancho', ...Array.from({ length: n - 2 }, (_, i) => `Desarrollo ${i + 1}`), 'Cierre'];
  return papeles.map((papel, i) => ({
    papel,
    duracion: dur,
    descripcion: i === 0 ? `Abre fuerte: lo primero que se ve debe detener el scroll. Presenta "${mensaje}".`
      : i === n - 1 ? 'Cierra con el logotipo o el llamado a la acción y deja un respiro al final.'
      : 'Describe aquí qué se ve y qué se mueve en esta escena.',
    texto: i === 0 ? (p.textoPantalla?.split('\n')[0] || '') : '',
  }));
}

export function briefMd(p) {
  const tipo = de(TIPOS, p.tipo), formato = de(FORMATOS, p.formato), estilo = de(ESTILOS, p.estilo), audio = de(AUDIO, p.audio);
  const plat = PLATAFORMAS[p.plataforma]; const modelo = de(plat.modelos, p.modelo); const esf = de(ESFUERZOS, p.esfuerzo);
  const celda = (x) => String(x || '').trim().replace(/\|/g, '/').replace(/\r?\n+/g, '<br>'); // el segundo a segundo va en renglones
  let t = 0;
  const filas = (p.escenas || []).map((e, i) => {
    const ini = t; t += Number(e.duracion) || 0;
    return `| ${i + 1} | ${tc(ini, p.fps)} – ${tc(t, p.fps)} | ${celda(e.papel)} | ${celda(e.descripcion)} | ${celda(e.texto) || '—'} |`;
  });
  return `# ${p.nombre || 'Video sin título'} · brief

> Generado por TAMO CREATOR. Este archivo es la fuente de verdad del proyecto: el agente no cambia el orden, ni agrega o quita escenas, sin que el usuario edite este documento.

## Qué se va a hacer
- **Tipo:** ${tipo?.titulo} — ${tipo?.resumen}
- **Formato:** ${formato?.id} (${formato?.w}×${formato?.h}) · ${p.fps} fps · ${p.duracion} s
- **Estilo visual:** ${estilo ? `${estilo.titulo} — ${estilo.nota}` : propia(p) ? 'Referencia propia del usuario (ver «Dirección de estilo»)' : 'Sin definir'}
- **Mensaje:** ${p.mensaje || 'Sin definir'}
- **Para quién:** ${p.audiencia || 'Sin definir'}

${propia(p) ? seccionPropia(p) : seccionEstilo(p, estilo)}## Texto en pantalla
${p.textoPantalla?.trim() || '_Sin texto definido._'}

## Referencias
${p.referencias?.trim() || '_Sin referencias._'}

## Material del usuario
${limpia(p.carpetaMaterial) ? `Carpeta: \`${limpia(p.carpetaMaterial)}\` (solo lectura)` : '_No aplica o sin definir._'}

## Audio
- **Decisión:** ${audio?.titulo}
${p.audio === 'carpeta' ? `- **Carpeta de sonidos:** ${limpia(p.carpetaAudio) ? `\`${limpia(p.carpetaAudio)}\` (solo lectura)` : 'el usuario no la indicó: el video va sin audio'}` : ''}
${p.audio === 'generado' ? '- El usuario fue avisado de que el audio generado suena genérico y repetitivo. Tratarlo como referencia.' : ''}

## Producción
- **Plataforma:** ${plat.titulo} · **Modelo:** ${modelo?.titulo} · **Esfuerzo:** ${esf?.titulo} · **Acceso:** ${de(ACCESOS, completo(p) ? 'completo' : 'protegido').titulo}
- **Motor de motion graphics:** ${MOTORES[p.motor]?.titulo}

## Storyboard aprobado
| # | Tiempo | Papel | Qué se ve | Texto en pantalla |
| --- | --- | --- | --- | --- |
${filas.join('\n') || '| – | – | – | Sin escenas todavía | – |'}
`;
}

/* ── reglas que valen igual para producir y para corregir ── */
const PROPUESTA_EJEMPLO = `\`\`\`json
{
  "generaciones": [
    {
      "id": "toma-01",
      "descripcion": "Playa al amanecer; la cámara avanza despacio",
      "escena": 1,
      "modelo": "nombre_tal_como_aparece_en_el_indice",
      "parametros": { "prompt": "…", "aspect_ratio": "16:9" }
    }
  ]
}
\`\`\``;

function reglas(p) {
  const f = de(FORMATOS, p.formato);
  const libre = p.plataforma === 'claude' && p.motor === 'libre';
  const lienzo = { '16:9': ' --resolution landscape', '9:16': ' --resolution portrait', '1:1': ' --resolution square' }[p.formato] || '';
  const sonidos = limpia(p.carpetaAudio), material = necesita(p, 'material') ? limpia(p.carpetaMaterial) : '';

  const lista = [
    'Trabaja solo dentro de esta carpeta y no guardes nada fuera de ella. Si ves un `CLAUDE.md` o `AGENTS.md` de la app TAMO CREATOR, ignóralo: es para desarrollar la app, no para este video.',
    'El usuario ya aprobó el plan y quiere el archivo terminado. No abras previews, Studio ni otras apps, y no te detengas a esperar a que las vea, aunque una skill lo sugiera: revisa tú los cuadros y exporta el MP4.',
    'No publiques ni subas nada, no uses renders en la nube y no envíes comentarios ni telemetría.',
    libre
      ? 'Elige tú la técnica (HTML/CSS, canvas, three.js o Hyperframes) y haz que el render se pueda repetir. Antes de empezar, explica en una línea qué elegiste y por qué.'
      : `Usa **Hyperframes** (skills \`hyperframes\` y \`hyperframes-cli\`). Si no encuentras la skill, detente y dilo; no improvises otro motor. Ejecútalo siempre como \`npx hyperframes <comando>\`, no con \`npm run\`. Si la composición todavía no existe, créala con \`npx hyperframes init composicion --example blank${lienzo} --non-interactive --skip-skills\`. Comprueba que mida ${f?.w}×${f?.h} y expórtala con \`npx hyperframes render composicion -o exports/vNN.mp4 --fps ${p.fps} --quality delivery\`.`,
  ];
  lista.push('Antes de empezar, arma tu lista de pasos con tu herramienta de tareas o de plan (TaskCreate y TaskUpdate, o TodoWrite: la que tengas): de 4 a 8 pasos cortos, en español y en el orden en que los harás (por ejemplo «Leer el brief», «Construir la escena 1», «Renderizar el video»). Marca cada uno al empezarlo y al terminarlo: el usuario ve esa lista como barra de avance.');
  if (p.tipo === '3d') lista.push('Es una pieza 3D: usa three.js (skills `threejs-*`). Cuida luces, materiales y movimiento de cámara; nada de cámara estática sin intención.');
  if (completo(p)) {
    lista.push('Tienes acceso completo a esta computadora: úsalo solo para este video. No borres ni cambies nada fuera de esta carpeta, no cambies configuraciones del sistema y no instales nada que no haga falta. Si instalas o usas otro programa, dilo en `REPORTE.md`.');
    lista.push(`Usa ${libre ? 'la técnica que elegiste' : 'Hyperframes'} y FFmpeg como base. Usa otros programas solo si de verdad mejoran el video.`);
  } else {
    lista.push(p.plataforma === 'codex'
      ? 'Si un comando necesita permiso, pídelo y explica para qué en una frase.'
      : `Para crear y exportar, usa solo estos programas: ${libre ? '`node`, `npm`, `npx`, ' : '`npx hyperframes`, '}\`ffmpeg\` y \`ffprobe\`. No gastes intentos en rodear lo que esté bloqueado: si te hace falta algo más, dilo al final.`);
  }
  lista.push('Si necesitas una decisión del usuario, termina tu turno con una pregunta clara. Su respuesta te llegará en esta misma conversación.');

  if (material) lista.push(`Grabaciones del usuario: \`${material}\`. Esa carpeta es de **solo lectura**: no borres, muevas ni cambies nada ahí. Copia o convierte con FFmpeg a \`assets/material/\` solo lo que uses.`);
  if (p.audio === 'carpeta' && sonidos) {
    lista.push(`Audio: los sonidos del usuario están en \`${sonidos}\`. Esa carpeta es de **solo lectura**: no borres, muevas ni cambies nada ahí. Haz un inventario (nombre, duración con \`ffprobe\` y tipo: música, efecto o ambiente). Copia a \`assets/audio/\` solo lo que uses, con \`ffmpeg -i "original" -c copy "assets/audio/nombre.ext"\` (\`cp\` no funciona en esa carpeta). En \`REPORTE.md\`, explica qué pista va en cada escena, dónde cortarla y a qué volumen (música bajo la voz y efectos en los golpes de animación). No generes audio con IA.`);
  } else if (p.audio === 'carpeta') lista.push('Audio: el usuario no indicó su carpeta de sonidos. Entrega el video sin audio y recuérdaselo en el reporte. No generes audio con IA.');
  else if (p.audio === 'generado') lista.push('Audio: puedes generarlo con herramientas locales y gratuitas, pero aclara en tu reporte que es una pista de referencia. No lo presentes como sonido final.');
  else lista.push('Audio: entrega el video sin audio.');

  let texto = lista.map((l) => `- ${l}`).join('\n');
  if (necesita(p, 'higgsfield')) {
    texto += `

## IA generativa (Higgsfield): tú propones y el usuario aprueba
**No puedes generar ni gastar créditos.** No tienes acceso a la cuenta: no intentes usar la herramienta de Higgsfield ni otra forma de generar. El recorrido es:
1. Elige los modelos en \`.tamo/modelos-ia/INDICE.md\` y lee \`.tamo/modelos-ia/<modelo>.txt\` solo de los que vayas a usar. Usa únicamente los parámetros que aparezcan ahí.
2. Escribe \`GENERACIONES.json\` en esta carpeta con lo mínimo necesario. No pidas variantes "por si acaso": cada una cuesta.
3. Termina tu turno con un resumen breve. El usuario verá en la app el costo que da Higgsfield y decidirá qué aprobar.
4. Lo aprobado se descarga en \`assets/ia/\` y recibirás un aviso para continuar. Si necesitas otra ronda (por ejemplo, para animar una imagen que ya se generó), repite los pasos.

${PROPUESTA_EJEMPLO}

- \`id\`: solo minúsculas, números y guiones. Será el nombre del archivo.
- Para usar un archivo como referencia, escribe su ruta en el parámetro de medios que indique el modelo (\`image\`, \`video\`, \`start-image\`, \`image-references\`…). Debe estar en esta carpeta${material ? ' o en las grabaciones del usuario' : ''}. Se sube a la cuenta de Higgsfield del usuario cuando consulta el costo.`;
  }
  return texto;
}

const ENTREGA = `- Guarda el video en \`exports/\` con el siguiente número libre (\`v01.mp4\`, \`v02.mp4\`…). Nunca sobrescribas una versión anterior.
- Antes de exportar todo, saca un cuadro por escena y revísalo tú: texto dentro de los márgenes seguros, nada cortado y contraste legible.`;

export function promptMd(p) {
  const tipo = de(TIPOS, p.tipo), formato = de(FORMATOS, p.formato);
  return `Eres director de motion graphics y editor. Trabaja en esta carpeta de proyecto.

Lee primero \`BRIEF.md\` completo. Es la fuente de verdad: respeta el orden, los tiempos y el texto del storyboard.

## Encargo
Produce el video descrito en el brief: ${tipo?.titulo}, ${formato?.w}×${formato?.h}, ${p.fps} fps, ${p.duracion} s.

## Entrega
${ENTREGA}
- Si algo del brief no se puede hacer, dilo y propón una alternativa; no lo sustituyas en silencio.
- Al terminar, escribe en \`REPORTE.md\`: qué hiciste, qué quedó distinto al brief y por qué, y qué revisarías primero.${propia(p) ? ' Agrega dos o tres líneas sobre qué tomaste de la referencia del usuario y qué no se pudo.' : ''}

## Reglas
${reglas(p)}
`;
}

/** Esfuerzo para escribir el storyboard: al menos medio y como mucho alto (escribir no pide más). */
const ORDEN_ESFUERZO = ['low', 'medium', 'high', 'xhigh', 'max'];
export function esfuerzoStoryboard(p) {
  const i = ORDEN_ESFUERZO.indexOf(p.esfuerzo);
  return ORDEN_ESFUERZO[Math.min(2, Math.max(1, i < 0 ? 1 : i))];
}

/**
 * Encargo para que la IA escriba el storyboard (STORYBOARD.md). Entrega STORYBOARD.json, que la app revisa
 * (src/lib/storyboard.js) y pone en el Preview para que el usuario lo corrija.
 *   modo 'completo' → propone las escenas;  'detallar' → respeta las escenas del usuario y escribe su segundo a segundo.
 */
export function storyboardMd(p, modo = 'completo') {
  const formato = de(FORMATOS, p.formato), detallar = modo === 'detallar' && (p.escenas || []).length > 0;
  const motor = p.plataforma === 'claude' && p.motor === 'libre' ? 'código (HTML, CSS, canvas o three.js)' : 'Hyperframes (HTML, CSS y GSAP)';
  const n = escenasPara(p.duracion);
  const encargo = detallar
    ? `El usuario ya decidió sus escenas: están en la tabla «Storyboard aprobado» del brief. Respeta exactamente cuántas son (${p.escenas.length}), su orden, su papel, su duración y su texto en pantalla. Tu trabajo es escribir qué se ve en cada una y su segundo a segundo.`
    : `Escribe el storyboard del video: ${p.duracion} s en total, ${formato?.id} (${formato?.w}×${formato?.h}). Propón de ${Math.max(2, n - 1)} a ${n + 2} escenas, de 1.5 a 8 s cada una, con un gancho al principio y un cierre al final. Sigue el mensaje, el texto en pantalla y la dirección de estilo del brief. Las escenas que ya hay en el brief son una plantilla: cámbialas con libertad.`;
  return `Eres director de motion graphics. Trabaja en esta carpeta de proyecto.

Lee \`BRIEF.md\` completo y abre ${propia(p) ? 'los archivos de referencia del usuario que menciona' : `\`${referenciaEstilo(p.estilo)}\` (los cuadros del estilo que eligió el usuario)`}.

## Encargo
${encargo}

Para cada escena escribe, segundo a segundo, qué se ve y qué se mueve: cuándo entra cada elemento, cómo se mueve (dirección, velocidad, curva), cuándo cambia el plano y cómo pasa a la siguiente escena. Que sea concreto y se pueda producir con ${motor}: nada de «algo dinámico».

## Entrega
Escribe el archivo \`STORYBOARD.json\` en esta carpeta, con esta forma:

\`\`\`json
{
  "escenas": [
    {
      "papel": "Gancho",
      "duracion": 3,
      "que_se_ve": "La idea de la escena en una frase.",
      "texto": "El texto que se lee en pantalla (vacío si no lleva)",
      "segundos": [
        { "desde": 0, "hasta": 0.8, "que": "Qué se ve y qué se mueve en ese momento" },
        { "desde": 0.8, "hasta": 3, "que": "…" }
      ]
    }
  ],
  "notas": "Opcional: una o dos frases si tuviste que suponer algo."
}
\`\`\`

- \`duracion\` en segundos (de 0.5 a 60). La suma de todas debe dar ${p.duracion} s.
- \`segundos\`: tiempos desde el inicio de la escena, en orden y sin huecos, de 0 hasta su duración. De 2 a 6 momentos por escena.
- \`texto\`: usa el texto en pantalla del brief, tal cual. No inventes cifras, nombres ni datos.
- Escribe en español de México.

## Reglas
- Solo escribe el storyboard: no construyas el video, no renderices, no generes imágenes y no uses Hyperframes ni FFmpeg.${propia(p) ? ' Como el estilo es la referencia del usuario, escribe también `REFERENCIA.md` como lo pide el brief: lo usará la producción.' : ''}
- No cambies ningún otro archivo. No publiques ni subas nada.
- Si ves un \`CLAUDE.md\` o \`AGENTS.md\` de la app TAMO CREATOR, ignóralo: es para desarrollar la app.
- Antes de empezar, arma tu lista de pasos con tu herramienta de tareas o de plan (TaskCreate y TaskUpdate, o TodoWrite): de 3 a 5 pasos cortos en español. El usuario la ve como barra de avance.
- Si te falta algo, supón con criterio y dilo en \`notas\`; no te detengas a preguntar.
`;
}

/** Instrucciones que salen de los parámetros de corrección (los controles que define jriesgo). */
export function ajustesTexto(ajustes = {}, grupos = []) {
  const lineas = [];
  for (const g of grupos) for (const c of g.controles || []) {
    const v = ajustes[`${g.id}.${c.id}`];
    if (v == null || v === c.base) continue;
    const valor = c.tipo === 'rango' ? `${v > 0 && c.min < 0 ? '+' : ''}${v}` : v;
    lineas.push(`- ${(c.instruccion || `${c.titulo}: {valor}`).replace('{valor}', () => valor)}`);
  }
  return lineas;
}

const FORMA = { lapiz: 'trazo libre', circulo: 'círculo', flecha: 'flecha' };

/** Correcciones de UNA versión del video. `revision` = { correcciones, ajustes } de esa versión. */
export function correccionesMd(p, { nombre, local = false, revision, grupos = [] }) {
  const lista = [...revision.correcciones].sort((a, b) => a.t - b.t);
  const items = lista.map((c, i) => {
    const b = c.caja;
    const zona = b ? `zona marcada con ${FORMA[c.forma] || 'trazo'}: del ${Math.round(b.x * 100)} % al ${Math.round((b.x + b.w) * 100)} % del ancho y del ${Math.round(b.y * 100)} % al ${Math.round((b.y + b.h) * 100)} % del alto` : 'cuadro completo';
    return `### ${i + 1}. ${tc(c.t, p.fps)} (segundo ${c.t.toFixed(2)}${c.dur ? `, aplica durante ${c.dur} s` : ''})
- **Dónde:** ${zona}
- **Corrección:** ${c.texto?.trim() || '_(sin texto: pregunta al usuario antes de tocar esto)_'}${c.imagen ? `\n- **Captura:** \`correcciones/${c.imagen}\` (el trazo verde marca la zona)` : ''}`;
  });
  const ajustes = ajustesTexto(revision.ajustes, grupos);
  return `# Correcciones de ${nombre} · ${p.nombre || 'video'}

Versión revisada: ${local ? `\`${nombre}\` (el usuario lo abrió desde su computadora; puede no estar en esta carpeta)` : `\`exports/${nombre}\``}

Lee también \`BRIEF.md\`. Aplica SOLO lo que se pide aquí, a partir de la versión revisada. Lo demás está aprobado: no lo cambies.
Abre cada captura para ver exactamente qué marcó el usuario.

## Qué corregir
${items.join('\n\n') || '_Sin correcciones puntuales._'}
${ajustes.length ? `\n## Ajustes globales\nAplícalos una sola vez, con respecto a la versión revisada.\n${ajustes.join('\n')}\n` : ''}
## Entrega
${ENTREGA}
- Al terminar, agrega a \`REPORTE.md\` qué cambiaste y, si no pudiste hacer algo, por qué.

## Reglas
${reglas(p)}
`;
}

/**
 * Comando para trabajar desde la terminal. Es el mismo en PowerShell, Mac y Linux.
 * El agente abre el archivo por su cuenta: si se lo pasáramos desde PowerShell, los acentos llegarían dañados.
 * Se abre una conversación normal para que el usuario pueda responder y aprobar permisos.
 */
export function comando(p, archivo = 'PROMPT.md') {
  const orden = `"Lee ${archivo} y sigue sus instrucciones al pie de la letra."`; // sin acentos a propósito
  if (p.plataforma === 'codex') {
    const sinCreditos = necesita(p, 'higgsfield') ? ' -c shell_environment_policy.set.HIGGSFIELD_CREDENTIALS_PATH=sin-sesion' : '';
    const acceso = completo(p) ? '--sandbox danger-full-access --ask-for-approval never' : '--sandbox workspace-write --ask-for-approval on-request';
    return `codex ${acceso} -c model_reasoning_effort=${p.esfuerzo}${sinCreditos} ${orden}`;
  }
  // Con acceso completo, la primera vez Claude Code pide en la terminal aceptar el modo sin permisos.
  return `claude --model ${p.modelo} --effort ${p.esfuerzo} --permission-mode ${completo(p) ? 'bypassPermissions' : 'acceptEdits'} --settings .tamo/permisos.json ${orden}`;
}
