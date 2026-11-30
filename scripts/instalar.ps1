# TAMO CREATOR · instalación en Windows
#
#   powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1            (solo revisa e instala lo de la app)
#   powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1 -Todo      (además instala las herramientas que falten)
#   powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1 -Skills    (además instala las skills incluidas para Claude Code y Codex)
#
# No inicia sesión por ti en ningún servicio y no pide ni guarda llaves.

param([switch]$Todo, [switch]$Skills)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

function Existe($nombre) { return [bool](Get-Command $nombre -ErrorAction SilentlyContinue) }
function Linea($ok, $texto) { if ($ok) { Write-Host "  [ok] $texto" -ForegroundColor Green } else { Write-Host "  [--] $texto" -ForegroundColor Yellow } }

Write-Host "`nTAMO CREATOR · revisión del equipo`n" -ForegroundColor Cyan

if (-not (Existe 'node')) {
  Write-Host "Falta Node.js 22 o superior. Instálalo con:  winget install OpenJS.NodeJS.LTS" -ForegroundColor Red
  exit 1
}
$mayor = [int]((node -v) -replace '^v(\d+).*', '$1')
if ($mayor -lt 22) { Write-Host "Tu Node es $(node -v). Se necesita la versión 22 o superior (la pide Hyperframes). Actualízalo con:  winget install OpenJS.NodeJS.LTS" -ForegroundColor Red; exit 1 }
Linea $true "Node $(node -v)"

$faltan = @()
$herramientas = @(
  @{ cmd = 'git';        nombre = 'Git';          instalar = 'winget install Git.Git';                       necesario = $true  },
  @{ cmd = 'ffmpeg';     nombre = 'FFmpeg';       instalar = 'winget install Gyan.FFmpeg';                   necesario = $true  },
  @{ cmd = 'claude';     nombre = 'Claude Code';  instalar = 'npm install -g @anthropic-ai/claude-code';     necesario = $false },
  @{ cmd = 'codex';      nombre = 'Codex';        instalar = 'npm install -g @openai/codex';                 necesario = $false },
  @{ cmd = 'higgsfield'; nombre = 'Higgsfield';   instalar = 'npm install -g @higgsfield/cli';               necesario = $false }
)
foreach ($h in $herramientas) {
  $ok = Existe $h.cmd
  Linea $ok $h.nombre
  if (-not $ok) { $faltan += $h }
}

Write-Host "`nInstalando la app y Hyperframes (npm install)…" -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) { Write-Host "npm install falló." -ForegroundColor Red; exit 1 }

if ($faltan.Count -gt 0) {
  if ($Todo) {
    foreach ($h in $faltan) {
      Write-Host "`nInstalando $($h.nombre)…" -ForegroundColor Cyan
      Invoke-Expression $h.instalar
    }
  } else {
    Write-Host "`nFalta instalar (corre de nuevo con -Todo, o hazlo a mano):" -ForegroundColor Yellow
    foreach ($h in $faltan) { Write-Host "    $($h.instalar)" }
    Write-Host "  Necesitas al menos Claude Code o Codex. Higgsfield solo si vas a usar IA generativa."
  }
}

if ($Skills) {
  Write-Host "`nInstalando las skills incluidas (no se toca ninguna que ya tengas)…" -ForegroundColor Cyan
  node scripts/instalar-skills.mjs
  if ($LASTEXITCODE -ne 0) { Write-Host "No se pudieron instalar todas las skills." -ForegroundColor Red; exit 1 }
}

if ($Todo) {
  Write-Host "`nPreparando el navegador que usa Hyperframes para exportar (si falta, se descarga)…" -ForegroundColor Cyan
  $env:HYPERFRAMES_NO_TELEMETRY = '1'
  npx --no-install hyperframes browser ensure
  if ($LASTEXITCODE -ne 0) { Write-Host "No quedó listo. Hyperframes lo intentará de nuevo al exportar." -ForegroundColor Yellow }
}

Write-Host "`nSiguiente paso, inicia sesión con TUS cuentas (solo la primera vez):" -ForegroundColor Cyan
Write-Host "    claude auth login       (hace falta aunque ya uses la app de Claude)"
Write-Host "    codex                   (si usas Codex)"
Write-Host "    higgsfield auth login   (si usas IA generativa)"
Write-Host "`nPara abrir la app:" -ForegroundColor Cyan
Write-Host "    npm run dev"
Write-Host "  y entra a  http://localhost:5180`n"
