# TAMO CREATOR · desinstalador
#
# Lo abre Windows desde Configuración > Aplicaciones > TAMO CREATOR > Desinstalar.
# Quita la app, sus accesos y su registro. Tus proyectos y tu .env se quedan donde están.
# No toca Node.js, Git, FFmpeg, Claude Code, Codex, Higgsfield ni las skills: se instalaron aparte.
#
#   -Si      no pregunta
#   -Prueba  no toca los accesos ni el registro y no pregunta (para probarlo)

param([switch]$Si, [switch]$Prueba)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$raiz = (Split-Path -Parent $PSScriptRoot).TrimEnd('\')
. (Join-Path $PSScriptRoot 'comun.ps1')
if ($Prueba) { $Si = $true }
$script:SinPreguntas = [bool]$Si
# Fuera de la carpeta que se va a borrar (Windows no deja borrar la carpeta en la que está parado un programa).
$temporal = [IO.Path]::GetTempPath()
Set-Location -LiteralPath $temporal
[Environment]::CurrentDirectory = $temporal

$codigo = 0
try {
  Write-Host ''
  Write-Host '  TAMO CREATOR · desinstalar' -ForegroundColor DarkYellow
  if (-not (Test-Path -LiteralPath (Join-Path $raiz $script:NombreMarca))) {
    throw "$raiz no es una instalación hecha con el instalador (le falta $($script:NombreMarca)). No borro nada."
  }
  if (Test-Path -LiteralPath (Join-Path $raiz '.git')) { throw "$raiz es un repositorio de Git. No borro nada." }

  $proyectos = Join-Path $raiz 'proyectos'
  $conProyectos = @(Get-ChildItem -LiteralPath $proyectos -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne '.gitkeep' }).Count -gt 0
  $conEnv = Test-Path -LiteralPath (Join-Path $raiz '.env')
  Write-Nota "Quito la app de:  $raiz"
  if ($conProyectos) { Write-Nota "Tus proyectos se quedan en:  $proyectos" }
  Write-Nota 'Node.js, Git, FFmpeg, Claude Code, Codex, Higgsfield y las skills no se tocan.'
  if (-not $script:SinPreguntas -and -not (Read-SiNo '¿Desinstalo TAMO CREATOR?' $false)) {
    throw (New-Object System.OperationCanceledException 'No se desinstaló nada.')
  }

  if (-not (Stop-ServidorDe $raiz)) {
    throw 'TAMO CREATOR tiene una producción o una generación en curso (o no respondió). Espera a que termine o detenla desde la app, y vuelve a desinstalar. Si ya la cerraste, reinicia tu computadora e inténtalo otra vez.'
  }

  if (-not $Prueba) {
    # Solo quita los accesos que abren ESTA copia.
    & (Join-Path $raiz 'scripts\crear-acceso.ps1') -Quitar
    Unregister-Desinstalador $raiz
  }

  $conservar = @($script:NombreMarca, '.env')
  if ($conProyectos) { $conservar += 'proyectos' }
  foreach ($item in @(Get-ChildItem -LiteralPath $raiz -Force)) {
    if ($conservar -contains $item.Name) { continue }
    Remove-Arbol $item.FullName $raiz
  }
  # La marca va al final: si algo falló antes, se puede volver a desinstalar.
  Remove-Item -LiteralPath (Join-Path $raiz $script:NombreMarca) -Force
  if (@(Get-ChildItem -LiteralPath $raiz -Force).Count -eq 0) { Remove-Item -LiteralPath $raiz -Force }

  Write-Host ''
  Write-Host '  Listo: TAMO CREATOR se desinstaló.' -ForegroundColor DarkYellow
  if ($conProyectos) { Write-Nota "Tus proyectos siguen en:  $proyectos" }
  if ($conEnv) { Write-Nota "Tu configuración sigue en:  $(Join-Path $raiz '.env')" }
  if ($conProyectos -or $conEnv) { Write-Nota 'Bórralos tú cuando ya no los quieras.' }
  Write-Nota 'Si ya no usas Node.js, Git, FFmpeg o los programas de tus cuentas, quítalos desde Configuración > Aplicaciones'
  Write-Nota '(los de tus cuentas con  npm uninstall -g @anthropic-ai/claude-code @openai/codex @higgsfield/cli).'
} catch [System.OperationCanceledException] {
  Write-Host "`n  $($_.Exception.Message)" -ForegroundColor Yellow
  $codigo = 2
} catch {
  Write-Host "`n  No se pudo terminar de desinstalar." -ForegroundColor Red
  Write-Host "  $($_.Exception.Message)" -ForegroundColor Red
  $codigo = 1
} finally {
  if (-not $Si) { Write-Host ''; [void](Read-Host '  Presiona Enter para cerrar esta ventana') }
}
exit $codigo
