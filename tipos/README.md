# Muestras de los tipos de video

Cada carpeta es el video que se reproduce en una tarjeta del paso «Tipo de video». A diferencia de las muestras de estilo (`estilos/`), aquí la idea es enseñar **un ejemplo real de cada camino**: motion graphics hechos con código, tomas generadas de verdad con IA y material grabado de verdad.

- `npm run tipos` las arma todas en tu computadora. `npm run tipos -- ia 3d` arma solo esas.
- El resultado va a `public/tipos/<id>.mp4` (960×540, sin audio) y `public/tipos/<id>.jpg` (la portada).
- **Armar las muestras no usa ninguna cuenta ni gasta créditos.** Las tomas de IA ya están guardadas en la carpeta `assets/` de cada muestra; el script solo las compone.

## De dónde sale cada una

| Carpeta | Tipo | Qué es |
| --- | --- | --- |
| `motion/` | Full motion graphics | Montaje (`montaje.json`) de cuatro muestras de estilo de `public/estilos/`. Todo es código. Necesita haber corrido antes `npm run estilos`. |
| `motion-ia/` | Motion graphics + IA generativa | Fondo generado con IA (`assets/seda.mp4`) y, encima, el título y los rótulos hechos con código. |
| `video-motion/` | Tu video + motion graphics | Un tramo del making-of del corto ABDUKTION, de TAMO STUDIO (`video.mp4`): grabaciones reales en el estudio de captura de movimiento con títulos y rótulos encima. |
| `video-ia/` | Tu video editado con IA | Un plano real de ABDUKTION (`assets/original.mp4`) y su continuación generada con IA a partir del último cuadro (`assets/extendida.mp4`). Los rótulos y la línea de tiempo dicen qué parte es cuál. |
| `ia/` | Full IA generativa | Una toma generada por completo con IA (`assets/dunas.mp4`), con el prompt escrito abajo. |
| `3d/` | Motion graphics 3D | Escena de three.js renderizada cuadro por cuadro con Hyperframes. Todo es código. |

### Las tomas generadas con IA

Se generaron el 3 de diciembre de 2026 con **MAGI-2** en Higgsfield, desde la cuenta de Santiago: tres tomas de 5 s a 1080p, 12.5 créditos cada una (37.5 en total). Si se quieren cambiar hay que generarlas otra vez, y eso sí gasta créditos: se cotiza primero y se pide permiso.

- `ia/assets/dunas.mp4` — toma aérea sobre dunas al atardecer, un viajero camina por la cresta dejando huellas; luz ámbar, viento que levanta arena, lente anamórfica.
- `motion-ia/assets/seda.mp4` — tela de seda ámbar ondeando en cámara lenta sobre fondo carbón, con la mitad izquierda del cuadro vacía para el título.
- `video-ia/assets/extendida.mp4` — continuación del plano «UNA MESA» de ABDUKTION a partir de su último cuadro: se encienden reflectores dorados y cae confeti.

### El material de ABDUKTION

Es de TAMO STUDIO y se usa con permiso de Santiago. Al publicar el repositorio, estos fragmentos quedan a la vista de cualquiera (incluidas las personas que salen en el making-of): si alguna toma no debe ser pública, se cambia aquí antes de subirla.

## Reglas

1. Composiciones (`index.html`) con las mismas reglas técnicas que `estilos/README.md`: raíz `data-composition-id="main"`, 1920×1080, 30 fps, sin audio, todo en función del tiempo y `npx hyperframes check tipos/<id>` sin errores.
2. **Rótulos grandes.** La tarjeta mide más o menos la quinta parte del video: un rótulo de menos de 44 px no se lee.
3. **Decir qué es qué.** Si una muestra mezcla material grabado, IA y código, lo dice en pantalla («Original · tu video», «Extendido con IA», «Fondo · IA generativa»).
4. **Ciclo limpio.** Las muestras con video entran y salen por negro (la capa `#velo`), porque una toma real no empata su último cuadro con el primero. Por eso `check` avisa `first_frame_empty`: es a propósito, y la portada se elige aparte con `tamo:portada`.
5. Sin marcas, logotipos ni material de terceros. Lo generado con IA no lleva personas reales ni imita la obra de nadie.
6. El video final de cada tarjeta debería pesar menos de 600 KB.
