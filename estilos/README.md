# Muestras de los estilos visuales

Cada carpeta es la muestra animada de un estilo del paso «Estilo visual». Es una composición de [Hyperframes](https://hyperframes.heygen.com) (HTML que se renderiza a video, siempre igual) y se convierte en el video que se reproduce en la tarjeta del estilo.

- La dirección de arte de cada estilo (paleta, tipografía, cámara, ritmo, qué evitar y prompts para IA) vive en `src/data/estilos.js`. La muestra debe seguirla.
- `npm run estilos` las renderiza todas en tu computadora (no usa ninguna cuenta ni la nube). `npm run estilos -- neon retro` renderiza solo esas.
- El resultado va a `public/estilos/<id>.mp4` (960×540, sin audio) y `public/estilos/<id>.jpg` (la portada).

## Reglas de cada muestra

1. `estilos/<id>/index.html`: una sola composición, raíz `data-composition-id="main"`, 1920×1080, 6 s, 30 fps, sin audio. GSAP desde el mismo CDN que `cinetico/`.
2. **Ciclo sin corte:** el cuadro del segundo 6 es igual al del segundo 0, porque la tarjeta la repite sin parar.
3. `<meta name="tamo:portada" content="2.75">` elige el cuadro de la portada: el más representativo del estilo.
4. Rótulo pequeño con el nombre del estilo (IBM Plex Mono, 28 px, mayúsculas, espaciado 0.14em) arriba a la izquierda, salvo que choque con el diseño.
5. Textos en español. Nada de marcas, logotipos, fotos ni material de terceros: todo se dibuja con código.
6. Solo las fuentes que trae Hyperframes: Inter, Montserrat, Outfit, Nunito, Oswald, League Gothic, Archivo Black, Space Mono, IBM Plex Mono, JetBrains Mono, EB Garamond, Playfair Display, Source Code Pro, Roboto, Open Sans, Lato y Poppins.
7. Todo depende del tiempo: nada de `Math.random()` sin semilla (usa mulberry32), `Date`, temporizadores, `requestAnimationFrame` ni `repeat: -1`.
8. `npx hyperframes check estilos/<id>` sin errores. Los avisos de estructura (`nested_structure_needs_subcomposition`, `timeline_track_too_dense`) no importan aquí; el texto que es textura lleva `data-layout-ignore`.
9. El video final debería pesar menos de 400 KB (nunca más de 900 KB): el ruido y el grano pesan mucho.
