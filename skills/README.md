# Skills

Las skills son instrucciones empaquetadas que Claude Code y Codex cargan para tareas concretas: Hyperframes, three.js, diseño de interfaz, etc.

| Carpeta | Qué contiene | ¿En GitHub? |
| --- | --- | --- |
| `vendor/` | Skills con licencia abierta (MIT, Apache) | Sí |
| `licencias/` | Licencias de repositorios que no las incluyen dentro de cada skill | Sí |
| `local/` | **Todas** las skills instaladas en tu computadora | No (`.gitignore`) |
| `MANIFEST.md` | La lista completa con licencia y origen | Sí |

## Por qué no están todas en GitHub
El repositorio es público. Algunas skills son de pago o privadas y su licencia prohíbe compartirlas (por ejemplo `motion-video-director`, licencia comercial de un solo usuario). Otras no declaran ninguna licencia, y sin permiso explícito no se pueden redistribuir. Publicarlas expondría al dueño del repositorio.

Quien clone el proyecto instala esas skills con su propia licencia o cuenta.

## Comandos
```
npm run instalar-skills    # instala las de vendor/ para Claude Code y Codex (no toca las que ya tengas)
npm run skills             # actualiza local/, vendor/ y MANIFEST.md con las de tu equipo (no borra otras de vendor/)
```

## Las que usa TAMO CREATOR
- `hyperframes`, `hyperframes-cli`, `hyperframes-registry` y `media-use`: motor de motion graphics. Incluidas en `vendor/`. Son idénticas a las de la versión 0.9.9 de [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes/tree/v0.9.9) (Apache 2.0, © 2026 HeyGen, Inc.). Lo único que se agregó fue el archivo `LICENSE`.
- `threejs-*`: para los videos 3D. Incluidas en `vendor/`.
- Para la IA generativa no hace falta otra skill: la app le prepara al agente el catálogo de modelos, y el usuario aprueba cada gasto.
