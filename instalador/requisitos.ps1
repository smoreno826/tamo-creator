# TAMO CREATOR · instala Node.js, Git y FFmpeg con winget.
#
# Lo abre instalar.ps1 con permiso de administrador (por eso Windows muestra su aviso de permiso).
# Solo instala esos tres programas, de la fuente oficial de winget. No hace nada más.
#
#   -Paquetes OpenJS.NodeJS.LTS,Git.Git,Gyan.FFmpeg
#   -Simular   muestra lo que haría, sin instalar nada (para probarlo)

param([Parameter(Mandatory = $true)][string]$Paquetes, [switch]$Simular)

$ErrorActionPreference = 'Continue'
$permitidos = [ordered]@{ 'OpenJS.NodeJS.LTS' = 'Node.js LTS'; 'Git.Git' = 'Git'; 'Gyan.FFmpeg' = 'FFmpeg' }
$ids = @($Paquetes -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })

$winget = (Get-Command winget -ErrorAction SilentlyContinue).Source
if (-not $winget) {
  $alterno = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\winget.exe'
  if (Test-Path -LiteralPath $alterno) { $winget = $alterno }
}

Write-Host ''
Write-Host '  TAMO CREATOR · instalo lo que le falta a tu equipo' -ForegroundColor DarkYellow
Write-Host '  Esta ventana tiene permiso de administrador y se cierra sola al terminar.' -ForegroundColor Gray
Write-Host ''

$fallas = 0
foreach ($id in $ids) {
  if (-not $permitidos.Contains($id)) { Write-Host "  [--] $id no es uno de los programas que instala TAMO CREATOR. Se omite." -ForegroundColor Yellow; $fallas++; continue }
  Write-Host "  Instalando $($permitidos[$id])…" -ForegroundColor Cyan
  $argumentos = @('install', '--id', $id, '--exact', '--source', 'winget', '--silent', '--accept-package-agreements', '--accept-source-agreements')
  if ($Simular) { Write-Host "  (simulado) winget $($argumentos -join ' ')"; continue }
  if (-not $winget) { Write-Host '  [--] No encontré winget.' -ForegroundColor Yellow; $fallas++; continue }
  & $winget @argumentos
  # Si ya estaba instalado, winget responde con un código distinto de cero; el instalador vuelve a revisar al final.
  if ($LASTEXITCODE -eq 0) { Write-Host "  [ok] $($permitidos[$id])" -ForegroundColor Green }
  else { Write-Host "  [--] winget terminó con el código $LASTEXITCODE para $($permitidos[$id]). El instalador revisa si quedó." -ForegroundColor Yellow }
}

Write-Host ''
Write-Host '  Terminé. Vuelve a la ventana del instalador.' -ForegroundColor Gray
if (-not $Simular) { Start-Sleep -Seconds 4 }
exit $fallas
