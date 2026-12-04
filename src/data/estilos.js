// Base de estilos visuales de TAMO CREATOR: lo que ve el usuario al elegir y lo que recibe su agente.
//
// Cada estilo tiene su muestra animada (estilos/<id>/index.html, renderizada con «npm run estilos» en
// public/estilos/<id>.mp4 y .jpg), su dirección de arte y dos prompts para IA generativa (Higgsfield).
// Las ideas parten de las categorías y de la forma de escribir prompts de bibliotecas como prompt-motion.com
// (dirección → estructura → construcción), pero todos los textos, prompts y muestras son propios de TAMO CREATOR.
//
// Campos:
//   paleta     → máximo 3 colores más blanco y negro: [fondo, texto, acento, (segundo acento)].
//   fondo/a/b  → fondo, color principal y secundario (los usan el storyboard y el brief).
//   tecnica    → cómo se construye con HTML, CSS, GSAP o canvas (para el agente).
//   imagen     → prompt en inglés para generar imágenes con este look (los modelos responden mejor en inglés).
//   video      → prompt en inglés para generar tomas de video con este look.
//
// La tipografía de un video siempre se hace con código: la IA generativa todavía escribe mal.

export const ESTILOS = [
  {
    id: 'cinetico', titulo: 'Tipografía cinética', categoria: 'Tipografía',
    nota: 'Palabras enormes que entran al ritmo y cortan en seco.',
    ideal: 'Reels, anuncios cortos, frases y lanzamientos.',
    fondo: '#0e0e0e', a: '#ff4a1c', b: '#f4f1ea',
    paleta: ['#0e0e0e', '#f4f1ea', '#ff4a1c'],
    tipografia: 'League Gothic (condensada) en mayúsculas para las palabras; IBM Plex Mono pequeña para rótulos.',
    concepto: 'Las palabras son la imagen: una idea por golpe y cada cambio cae en el beat.',
    camara: 'Fija. El movimiento sale de cortes, máscaras y golpes de escala (1.00 → 1.07 en el beat).',
    ritmo: '120 BPM: un cambio por beat (0.5 s), cortes secos, sin fundidos. Cada 4 beats, un cambio grande (el fondo se inunda de color, una cifra cuenta o una marquesina cruza).',
    evitar: 'Fundidos lentos, rebotes, sombras, degradados y más de un color de acento por frase.',
    tecnica: 'Palabras dentro de máscaras (overflow hidden) que suben con yPercent en 0.2–0.26 s expo.out; golpes con tl.set de escala en el beat y regreso en 0.35 s; marquesinas con texto en contorno (-webkit-text-stroke) y una palabra rellena en acento.',
    imagen: 'Swiss-style typographic poster, giant condensed uppercase letters cropped by the frame edges, off-white and signal orange on near-black, flat hard lighting, crisp print texture, minimal, very high contrast',
    video: 'High-contrast black-and-white b-roll with a single signal-orange accent light, hard shadows, quick push-ins on the beat, fine film grain, energetic 120 bpm feel, static framing, no text',
  },
  {
    id: 'editorial', titulo: 'Editorial', categoria: 'Marca',
    nota: 'Retícula, serif elegante y mucho aire, como una revista.',
    ideal: 'Marcas, moda, cultura y producto premium.',
    fondo: '#f3efe6', a: '#1d1d1b', b: '#c2410c',
    paleta: ['#f3efe6', '#1d1d1b', '#c2410c'],
    tipografia: 'Playfair Display para titulares (con una palabra en itálica), Inter para el texto e IBM Plex Mono para folios y fechas.',
    concepto: 'Una página de revista que se compone sola: aparece la retícula, el titular se escribe en serif y cada bloque encuentra su lugar.',
    camara: 'Fija o con paneos muy lentos. Los bloques se deslizan sobre la retícula y se quedan quietos al llegar.',
    ritmo: 'Pausado: entradas de 0.6–0.9 s con ease largo, una cosa a la vez y pausas para leer.',
    evitar: 'Neón, brillos, rebotes, tipografía gruesa en todo y más de un acento.',
    tecnica: 'Líneas de retícula de 1–2 px que crecen con scaleX/scaleY; titular revelado línea por línea con máscara; párrafos palabra por palabra (opacidad y 6 px de desenfoque); bloques de color que entran con clip-path.',
    imagen: 'Editorial magazine spread, generous negative space, elegant serif headline, warm off-white paper, ink-black text blocks, one terracotta accent shape, soft natural window light, flat lay, refined and calm',
    video: 'Slow editorial b-roll: soft daylight sliding across warm paper and linen textures, terracotta and ink tones, gentle lateral dolly, shallow depth of field, calm and refined, no text',
  },
  {
    id: 'interfaz', titulo: 'Producto e interfaz', categoria: 'Producto',
    nota: 'Tarjetas, botones y un cursor que muestran cómo funciona.',
    ideal: 'Apps, software, tiendas en línea y tutoriales.',
    fondo: '#eef0f4', a: '#4f46e5', b: '#0f172a',
    paleta: ['#eef0f4', '#0f172a', '#4f46e5'],
    tipografia: 'Inter (500 a 700) con números tabulares, sin adornos.',
    concepto: 'La interfaz es la protagonista: las tarjetas se ensamblan, el cursor hace clic y la pantalla responde.',
    camara: 'Inclinación 3D leve (8–12°) y acercamientos suaves al punto donde ocurre la acción.',
    ritmo: 'Cada clic dispara un cambio. Movimientos de 0.4–0.6 s y pausas para leer lo que pasó.',
    evitar: 'Capturas o logotipos de otras marcas, ondas alrededor del clic, sombras duras y rebotes en la interfaz.',
    tecnica: 'Tarjetas en HTML/CSS con sombras suaves y esquinas redondeadas; cursor en SVG que viaja con power2.inOut y «presiona» con una escala de 0.92; el botón cambia de estado (morph de ancho y texto); notificaciones que entran desde un borde.',
    imagen: 'Clean product UI mockup floating in soft studio light, rounded white cards with subtle shadows on a cool light-gray background, indigo accent buttons, minimal dashboard, slight isometric perspective, crisp and modern, no real brand logos',
    video: 'Smooth camera glide over floating UI cards in a bright minimal studio, soft shadows, cool gray background with indigo highlights, gentle parallax, clean and modern, no text, no logos',
  },
  {
    id: 'datos', titulo: 'Datos y gráficas', categoria: 'Explicativo',
    nota: 'Cifras que cuentan, barras que crecen y líneas que se dibujan.',
    ideal: 'Resultados, finanzas, encuestas y explicativos con números.',
    fondo: '#0b1020', a: '#38bdf8', b: '#f59e0b',
    paleta: ['#0b1020', '#e6ebff', '#38bdf8', '#f59e0b'],
    tipografia: 'Inter 700 para cifras y títulos; IBM Plex Mono para ejes y etiquetas.',
    concepto: 'Un dato a la vez: primero la cifra protagonista y después la gráfica que la respalda.',
    camara: 'Fija, o un paneo lateral que acompaña a la línea mientras se dibuja.',
    ritmo: 'Las cifras cuentan en 1.2–1.6 s y se detienen en seco; las barras crecen escalonadas cada 60–80 ms.',
    evitar: 'Gráficas en 3D falso, más de dos series, ejes sin etiqueta y decimales innecesarios.',
    tecnica: 'SVG o canvas manejados desde un tween de GSAP; cifras con textContent y snap; líneas con stroke-dashoffset y un punto que recorre la línea; etiquetas que llegan después de su dato.',
    imagen: 'Elegant data visualization artwork, glowing sky-blue line chart and amber bars on deep navy, thin grid lines, precise and minimal infographic style, soft glow, high clarity',
    video: 'Abstract data b-roll: thin sky-blue light lines tracing upward curves over a deep navy grid, amber points lighting up one by one, slow lateral camera move, clean and precise, no text',
  },
  {
    id: 'blueprint', titulo: 'Diagrama técnico', categoria: 'Explicativo',
    nota: 'Cuadrícula, cotas y piezas que explican cómo funciona algo.',
    ideal: 'Procesos, productos físicos, arquitectura e ingeniería.',
    fondo: '#0d2747', a: '#e3eeff', b: '#ffcc4d',
    paleta: ['#0d2747', '#e3eeff', '#ffcc4d'],
    tipografia: 'IBM Plex Mono para cotas y etiquetas; Inter para títulos.',
    concepto: 'Un plano que se dibuja frente a ti: primero la cuadrícula, luego las piezas y al final las cotas que las explican.',
    camara: 'Paneos lentos y acercamientos a la pieza que se está explicando.',
    ritmo: 'Trazos de 0.6–1 s; cada etiqueta llega 0.2 s después de su línea.',
    evitar: 'Sombras, degradados, papel arrugado y líneas que aparecen sin dibujarse.',
    tecnica: 'SVG con stroke-dashoffset (pathLength="100") para cada trazo; cotas con flechas y etiqueta en mono; una sola pieza resaltada en el acento; la cuadrícula con dos grosores de línea.',
    imagen: 'Technical blueprint illustration, white precise line drawing of a mechanical device on deep blueprint blue, dimension lines and callouts, fine grid, one yellow highlighted component, engineering drawing style, crisp vector look',
    video: 'Blueprint line drawing assembling itself on deep blue paper: white technical lines draw in, one yellow-highlighted part rotates slowly, gentle camera push-in, clean engineering aesthetic, no readable text',
  },
  {
    id: 'bauhaus', titulo: 'Geométrico', categoria: 'Abstracto',
    nota: 'Círculos, barras y colores planos que se reacomodan como un póster.',
    ideal: 'Identidad de marca, aperturas y eventos culturales.',
    fondo: '#efe6d5', a: '#e63322', b: '#1f4fa8',
    paleta: ['#efe6d5', '#1b1b1b', '#e63322', '#1f4fa8', '#f2b705'],
    tipografia: 'Archivo Black, poco texto y en bloques.',
    concepto: 'Formas primarias sobre una retícula que se recomponen, como un póster suizo en movimiento.',
    camara: 'Fija: se mueven las formas, no la cámara.',
    ritmo: 'Recomposiciones de 0.5–0.7 s con ease de entrada y salida, y pausas de 0.3–0.4 s.',
    evitar: 'Degradados, sombras, texturas fotográficas y colores fuera de la paleta.',
    tecnica: 'Retícula de módulos cuadrados; cada módulo con una forma (círculo, medio círculo, cuarto, barra) que gira en pasos de 90° o cambia de color; transform-origin en las esquinas para giros «de bisagra».',
    imagen: 'Bauhaus-inspired geometric poster, flat circles, semicircles and bars in red, blue and yellow on warm cream paper, black typography block, strict grid, flat color, subtle print grain',
    video: 'Flat geometric shapes in red, blue and yellow sliding and rotating on a cream grid, Bauhaus poster style, crisp flat colors, smooth eased motion, static camera, no text',
  },
  {
    id: 'gradiente', titulo: 'Gradiente líquido', categoria: 'Suave',
    nota: 'Color que fluye lento detrás de tarjetas de vidrio.',
    ideal: 'Apps, bienestar, tecnología amable e IA.',
    fondo: '#0d0b1f', a: '#7b5cff', b: '#ff7a59',
    paleta: ['#0d0b1f', '#7b5cff', '#ff7a59', '#ffd1e8'],
    tipografia: 'Outfit en peso medio, con mucho espacio entre líneas.',
    concepto: 'Un fondo vivo de color que fluye detrás de una tarjeta de vidrio esmerilado.',
    camara: 'Fija: el color se mueve y el texto se queda quieto.',
    ritmo: 'Lento y continuo; los cambios de contenido duran 1–1.5 s.',
    evitar: 'Bandas visibles en el degradado, demasiados colores y texto sobre zonas sin contraste.',
    tecnica: 'Manchas de color grandes y desenfocadas que recorren curvas periódicas (seno y coseno del tiempo) para que el ciclo cierre solo; tarjeta con backdrop-filter, borde de 1 px claro y grano sutil encima.',
    imagen: 'Soft liquid gradient mesh, violet, coral and pale pink blending on deep indigo, frosted glass card floating in the center, smooth grain, dreamy and calm, high-end app aesthetic',
    video: 'Slow flowing liquid gradient, violet, coral and pale pink blobs drifting and merging on deep indigo, soft focus, subtle grain, calm hypnotic loop, no text',
  },
  {
    id: 'particulas', titulo: 'Partículas', categoria: 'Tecnología',
    nota: 'Miles de puntos que forman figuras y se deshacen.',
    ideal: 'Tecnología, IA, ciencia y aperturas abstractas.',
    fondo: '#05060a', a: '#6c7bff', b: '#e9ecff',
    paleta: ['#05060a', '#e9ecff', '#6c7bff'],
    tipografia: 'Space Mono pequeña para rótulos; la forma de puntos es la protagonista.',
    concepto: 'Un enjambre de puntos que se ordena en una forma (esfera, palabra o logotipo) y vuelve a dispersarse.',
    camara: 'Órbita lenta (3–5° por segundo) con un leve acercamiento.',
    ritmo: 'Se forma en 1.5–2 s y se dispersa más rápido (0.8 s); entre formas, una pausa breve.',
    evitar: 'Azar sin semilla, brillo excesivo y partículas encima del texto.',
    tecnica: 'Canvas dibujado desde el tiempo (evento hf-seek); posiciones de cada punto interpoladas entre formas con un ease; azar con semilla (mulberry32); la palabra se muestrea de un canvas fuera de pantalla.',
    imagen: 'Thousands of tiny luminous particles forming a perfect sphere in dark space, cool white and soft periwinkle glow, fine dust, depth of field, minimal and elegant sci-fi',
    video: 'Swarm of tiny glowing particles assembling into a sphere and then dispersing like dust, deep black background, periwinkle highlights, slow orbiting camera, smooth and hypnotic, no text',
  },
  {
    id: 'neon', titulo: 'Neón', categoria: 'Noche',
    nota: 'Trazos de luz que se dibujan y se encienden sobre negro.',
    ideal: 'Música, eventos, gaming y vida nocturna.',
    fondo: '#06060c', a: '#22e4ff', b: '#ff3df2',
    paleta: ['#06060c', '#22e4ff', '#ff3df2'],
    tipografia: 'Outfit o Montserrat en trazo, mayúsculas con letras espaciadas.',
    concepto: 'Líneas de luz que dibujan formas y letras, como un letrero que se enciende de noche.',
    camara: 'Deslizamientos laterales lentos y profundidad con desenfoque.',
    ritmo: 'Trazos de 0.8–1.2 s; un solo parpadeo de encendido, nunca un parpadeo constante.',
    evitar: 'Parpadeo constante, brillo que vuelve ilegible el texto y demasiados colores.',
    tecnica: 'SVG con stroke-dashoffset y un brillo hecho con dos o tres copias del trazo (una nítida y otras más gruesas y transparentes); piso en perspectiva cuyas líneas avanzan con un periodo exacto para que el ciclo cierre.',
    imagen: 'Neon sign glowing in a dark wet alley at night, cyan and magenta tubes, reflections on wet asphalt, cinematic and moody, shallow depth of field, synthwave atmosphere',
    video: 'Neon tubes flickering on one by one in a dark rainy street, cyan and magenta glow reflecting in puddles, slow lateral dolly, cinematic night atmosphere, no readable text',
  },
  {
    id: 'retro', titulo: 'Retro VHS', categoria: 'Nostalgia',
    nota: 'Rótulos de cámara, desfase de color y ruido de cinta.',
    ideal: 'Música, moda y nostalgia de los 80 y 90.',
    fondo: '#120c1c', a: '#ff4fa0', b: '#4ff6ff',
    paleta: ['#120c1c', '#ff4fa0', '#4ff6ff'],
    tipografia: 'Space Mono en mayúsculas para los rótulos de cámara; Archivo Black para el título.',
    concepto: 'Una cinta casera de los 90: rótulos de cámara, desfase de color y barridos de tracking.',
    camara: 'Pequeños saltos de tracking y zoom digital en los golpes.',
    ritmo: 'Cortes secos; fallas cortas de 2 a 4 cuadros, nunca todo el tiempo.',
    evitar: 'Falla constante, ruido sin semilla y distorsión encima del texto importante.',
    tecnica: 'Título con dos copias desplazadas en magenta y cian (mix-blend-mode: screen); scanlines con repeating-linear-gradient; barra de tracking que baja en momentos fijos; rebanadas horizontales desplazadas en cuadros contados; contador de tiempo calculado del tiempo.',
    imagen: '1990s camcorder still, VHS scan lines and chroma bleed, magenta and cyan color fringing, soft analog blur, date stamp in the corner, nostalgic home-video look, slightly washed colors',
    video: 'Authentic VHS home video footage, scan lines, tracking noise bars rolling, magenta and cyan chromatic aberration, handheld camcorder zoom, warm nostalgic 1990s look, timestamp overlay',
  },
  {
    id: 'cromo', titulo: 'Cromo Y2K', categoria: 'Moda',
    nota: 'Letras de metal líquido, destellos y brillo dos mil.',
    ideal: 'Moda, música, belleza y lanzamientos llamativos.',
    fondo: '#0a0a12', a: '#b18cff', b: '#d9e1ea',
    paleta: ['#0a0a12', '#d9e1ea', '#b18cff'],
    tipografia: 'Archivo Black con relleno metálico y reflejos que la recorren.',
    concepto: 'Nostalgia Y2K: cromo líquido, destellos de estrella y reflejos que barren las letras.',
    camara: 'Giros suaves en 3D y acercamientos lentos.',
    ritmo: 'Reflejos que barren en 0.8 s; destellos de 2–3 cuadros en momentos precisos.',
    evitar: 'Cromo sin contraste (todo gris), destellos por todas partes y texto ilegible.',
    tecnica: 'Texto con background-clip: text y un degradado metálico de varias paradas; un brillo que cruza moviendo background-position; giro con rotateY y perspectiva; estrellas de 4 puntas en SVG que aparecen y desaparecen en 2–3 cuadros.',
    imagen: 'Liquid chrome 3D lettering with mirror reflections, Y2K aesthetic, lilac and silver tones on black, sparkling star flares, glossy blobs, high-end fashion editorial',
    video: 'Liquid chrome blob morphing and rotating in a black void, mirror reflections in silver and lilac, star sparkles flashing, slow 3D orbit, glossy Y2K aesthetic, no text',
  },
  {
    id: 'collage', titulo: 'Collage de papel', categoria: 'Artesanal',
    nota: 'Recortes, cinta y papel, con movimiento a saltos.',
    ideal: 'Moda, cultura, causas sociales y contenido con personalidad.',
    fondo: '#e9e1d0', a: '#e23b2e', b: '#151515',
    paleta: ['#e9e1d0', '#151515', '#e23b2e', '#c8a77a'],
    tipografia: 'Archivo Black recortada letra por letra; Space Mono para notas pequeñas.',
    concepto: 'Un collage hecho a mano: recortes que entran a saltos, cinta adhesiva y letras de recorte.',
    camara: 'Fija, con el temblor natural del stop-motion.',
    ritmo: 'Animado «a dos» (12 cuadros por segundo): cada pieza cambia cada 2 cuadros; entradas de 0.3–0.5 s.',
    evitar: 'Movimiento demasiado suave, fotos de terceros y demasiadas piezas a la vez.',
    tecnica: 'Tiempo cuantizado a 1/12 s (ease steps); cada letra en su propio recorte de papel con rotación y temblor con semilla; bordes rasgados con polígonos SVG irregulares; textura de papel con feTurbulence.',
    imagen: 'Handmade paper collage, torn kraft and cream paper pieces, red and black cut-out letters, masking tape strips, halftone dots, visible paper texture and soft shadows, analog zine aesthetic',
    video: 'Stop-motion paper collage animation, torn paper shapes and cut-out letters jumping into place, masking tape, 12 frames per second, handmade texture, warm cream and red tones, no readable words',
  },
];

/** Dónde vive la muestra animada de cada estilo (la sirve la app desde public/estilos/). */
export const muestraDe = (id) => ({ video: `/estilos/${id}.mp4`, portada: `/estilos/${id}.jpg` });

/** Dirección de arte del estilo, en el formato que recibe el agente (BRIEF.md). */
export function direccionDe(e) {
  return [
    `- **Concepto:** ${e.concepto}`,
    `- **Tipografía:** ${e.tipografia}`,
    `- **Paleta:** ${e.paleta.join(', ')} (fondo, texto y acentos; no agregues otros colores salvo blanco y negro).`,
    `- **Cámara:** ${e.camara}`,
    `- **Ritmo:** ${e.ritmo}`,
    `- **Cómo se construye:** ${e.tecnica}`,
    `- **Evitar:** ${e.evitar}`,
  ].join('\n');
}

/**
 * La opción extra del paso «Estilo visual»: el usuario sube su propia referencia (imagen o video) y Claude escribe
 * la dirección de arte a partir de ella. No tiene muestra animada: se ve la referencia misma.
 */
export const ESTILO_PROPIO = {
  id: 'propia', titulo: 'Tu propia referencia', categoria: 'Tuya',
  nota: 'Sube una imagen o un video y Claude toma de ahí el estilo.',
  fondo: '#1b1d1a', a: '#ffb700', b: '#fff8ef', paleta: [],
};

/** El estilo elegido, sea de la base o el tuyo (null si no hay). */
export const estiloDe = (id) => (id === ESTILO_PROPIO.id ? ESTILO_PROPIO : ESTILOS.find((e) => e.id === id) || null);
