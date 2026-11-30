#!/usr/bin/env bash
# TAMO CREATOR · instalación en macOS y Linux
#   bash scripts/instalar.sh            revisa e instala lo de la app
#   bash scripts/instalar.sh --todo     además instala las herramientas de npm que falten
#   bash scripts/instalar.sh --skills   además instala las skills incluidas para Claude Code y Codex
set -euo pipefail
cd "$(dirname "$0")/.."

TODO=0; SKILLS=0
for a in "$@"; do [ "$a" = "--todo" ] && TODO=1; [ "$a" = "--skills" ] && SKILLS=1; done

command -v node >/dev/null || { echo "Falta Node.js 22 o superior: https://nodejs.org"; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || { echo "Se necesita Node 22 o superior, porque lo pide Hyperframes (tienes $(node -v))."; exit 1; }
echo "[ok] Node $(node -v)"

faltan=()
revisa() { if command -v "$1" >/dev/null; then echo "[ok] $2"; else echo "[--] $2"; faltan+=("$3"); fi; }
revisa git "Git" "instala Git con el gestor de paquetes de tu sistema"
revisa ffmpeg "FFmpeg" "brew install ffmpeg   (o: sudo apt install ffmpeg)"
revisa claude "Claude Code" "npm install -g @anthropic-ai/claude-code"
revisa codex "Codex" "npm install -g @openai/codex"
revisa higgsfield "Higgsfield" "npm install -g @higgsfield/cli"

npm install

if [ ${#faltan[@]} -gt 0 ]; then
  echo; echo "Falta instalar:"
  for f in "${faltan[@]}"; do
    echo "    $f"
    if [ $TODO -eq 1 ] && [[ "$f" == npm\ install* ]]; then $f; fi
  done
fi

if [ $SKILLS -eq 1 ]; then
  echo; echo "Instalando las skills incluidas (no se toca ninguna que ya tengas)…"
  node scripts/instalar-skills.mjs
fi

if [ $TODO -eq 1 ]; then
  echo; echo "Preparando el navegador que usa Hyperframes para exportar (si falta, se descarga)…"
  HYPERFRAMES_NO_TELEMETRY=1 npx --no-install hyperframes browser ensure || echo "No quedó listo. Hyperframes lo intentará de nuevo al exportar."
fi

echo; echo "Inicia sesión con TUS cuentas:  claude auth login  ·  codex  ·  higgsfield auth login"
echo "Abre la app:  npm run dev   →  http://localhost:5180"
