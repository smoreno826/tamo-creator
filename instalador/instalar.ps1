# TAMO CREATOR · instalador para Windows
#
# Lo abre «Instalar TAMO CREATOR.cmd» con doble clic, en la carpeta que sale del ZIP.
# Instala la app solo para tu usuario, en  %LOCALAPPDATA%\Programs\TAMO CREATOR
# Pide permiso de administrador (el aviso de Windows) solo si falta Node.js, Git o FFmpeg.
# No inicia sesión por ti en ningún servicio, no pide ni guarda llaves y no gasta créditos.
# Si ya estaba instalada, la actualiza sin tocar tus proyectos ni tu .env.
#
# Opciones (para quien sabe usar la terminal):
#   -Agentes claude,codex,higgsfield   instala esos programas sin preguntar ("ninguno" para no instalar ninguno)
#   -Si                                no pregunta nada; los programas de tus cuentas solo se instalan si van en -Agentes
#   -Destino <carpeta>                 instala en otra carpeta
#   -Prueba                            para probar el instalador: no instala requisitos, no descarga el navegador,
#                                      no crea accesos ni registro, no abre la app y no pregunta

param([string]$Destino, [string[]]$Agentes, [switch]$Si, [switch]$Prueba)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$origen = (Split-Path -Parent $PSScriptRoot).TrimEnd('\')
. (Join-Path $PSScriptRoot 'comun.ps1')
if ($Prueba) { $Si = $true }
$script:SinPreguntas = [bool]$Si
$env:HYPERFRAMES_NO_TELEMETRY = '1'
$env:DO_NOT_TRACK = '1'
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$registro = Join-Path ([IO.Path]::GetTempPath()) 'tamo-creator-instalacion.log'
$TOTAL = 8

function Write-Portada([string]$version) {
  $a = 'DarkYellow'
  Write-Host ''
  Write-Host '   ██████████    ' -ForegroundColor $a -NoNewline; Write-Host 'TAMO CREATOR' -ForegroundColor White
  Write-Host '       ██        ' -ForegroundColor $a -NoNewline; Write-Host "Instalador para Windows · versión $version" -ForegroundColor Gray
  Write-Host '       ██' -ForegroundColor $a
  Write-Host '   ▄▄▄▄▄▄▄▄▄▄' -ForegroundColor $a
  Write-Host ''
}

# Node.js, Git y FFmpeg con winget, en UNA ventana con permiso de administrador (el aviso de Windows sale una vez).
function Install-Requisitos([string[]]$ids) {
  $nombres = @{ 'OpenJS.NodeJS.LTS' = 'Node.js LTS (licencia MIT)'; 'Git.Git' = 'Git (licencia GPL v2)'; 'Gyan.FFmpeg' = 'FFmpeg (licencia GPL)' }
  $paginas = @{ 'OpenJS.NodeJS.LTS' = 'https://nodejs.org (versión LTS)'; 'Git.Git' = 'https://git-scm.com/download/win'; 'Gyan.FFmpeg' = 'https://www.gyan.dev/ffmpeg/builds/' }
  if (-not (Test-Comando 'winget')) {
    Write-Falta 'No encontré winget, el instalador de programas de Windows. Instálalos desde su página y vuelve a abrir este instalador:'
    foreach ($id in $ids) { Write-Nota "· $($nombres[$id]):  $($paginas[$id])" }
    return
  }
  Write-Nota 'Los instalo con winget, el instalador de programas de Windows:'
  foreach ($id in $ids) { Write-Nota "  · $($nombres[$id])" }
  Write-Nota 'Windows te va a preguntar «¿Quieres permitir que esta aplicación haga cambios en el dispositivo?».'
  Write-Nota 'Elige «Sí». Al continuar aceptas las licencias de esos programas.'
  if (-not (Read-SiNo '¿Los instalo?' $true)) { Write-Falta 'No se instalaron.'; return }
  $archivo = Join-Path $PSScriptRoot 'requisitos.ps1'
  $linea = "-NoProfile -ExecutionPolicy Bypass -File `"$archivo`" -Paquetes `"$($ids -join ',')`""
  try {
    Start-Process -FilePath $ps -ArgumentList $linea -Verb RunAs -Wait | Out-Null
  } catch {
    Write-Falta 'No se dio el permiso de administrador, así que no se instalaron.'
  }
}

# Prepara la carpeta de destino. Solo se instala en una carpeta nueva, vacía o con una instalación anterior.
function Initialize-Destino([string]$destino, [string]$version) {
  if (Test-Path -LiteralPath (Join-Path $destino '.git')) { throw "$destino es un repositorio de Git. No instalo encima: elige otra carpeta." }
  $marca = Join-Path $destino $script:NombreMarca
  if (Test-Path -LiteralPath $destino) {
    $hayAlgo = @(Get-ChildItem -LiteralPath $destino -Force | Select-Object -First 1).Count -gt 0
    if (Test-Path -LiteralPath $marca) {
      if (-not (Stop-ServidorDe $destino)) {
        throw 'TAMO CREATOR está abierto y tiene una producción o una generación en curso (o no respondió). Espera a que termine, ciérralo y vuelve a abrir el instalador.'
      }
      Write-Nota 'Ya estaba instalada: la actualizo. Tus proyectos y tu .env se quedan como están.'
    } elseif ($hayAlgo) {
      throw "La carpeta $destino ya tiene archivos que no son de una instalación de TAMO CREATOR. No toco nada: vacíala tú o instala en otra carpeta con -Destino."
    }
  } else {
    New-Item -ItemType Directory -Path $destino | Out-Null
  }
  Write-Marca $destino $version 'instalando'
}

$codigo = 0
try { Start-Transcript -Path $registro -Force | Out-Null } catch { }
try {
  # --- antes de empezar ---
  if (Test-Path -LiteralPath (Join-Path $origen '.git')) {
    throw 'Abriste el instalador desde el repositorio. Para probarlo, arma el paquete con «npm run empaquetar» y usa el ZIP. Para desarrollar, usa scripts\instalar.ps1.'
  }
  foreach ($f in 'package.json', 'package-lock.json', 'server\index.mjs', 'scripts\abrir.ps1', 'scripts\crear-acceso.ps1', 'scripts\instalar-skills.mjs') {
    if (-not (Test-Path -LiteralPath (Join-Path $origen $f))) { throw "Al paquete le falta $f. Descarga el ZIP otra vez y extráelo completo." }
  }
  $version = (Get-Content -LiteralPath (Join-Path $origen 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
  if (-not $Destino) { $Destino = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\TAMO CREATOR' }
  $Destino = [IO.Path]::GetFullPath($Destino).TrimEnd('\')
  $reparar = [string]::Equals($Destino, [IO.Path]::GetFullPath($origen).TrimEnd('\'), [StringComparison]::OrdinalIgnoreCase)

  Write-Portada $version
  Write-Host '  Esto va a pasar:'
  Write-Host '    1. Reviso tu equipo: Node.js 22 o superior, Git y FFmpeg.'
  Write-Host '    2. Si falta alguno, lo instalo con winget. Solo entonces Windows te pide permiso.'
  Write-Host '    3. Copio la app a tu carpeta de programas (solo para tu usuario).'
  Write-Host '    4. Instalo sus piezas, Hyperframes incluido.'
  Write-Host '    5. Preparo el navegador con el que Hyperframes exporta.'
  Write-Host '    6. Te pregunto si instalo Claude Code, Codex y Higgsfield.'
  Write-Host '    7. Copio las skills incluidas, sin tocar las que ya tengas.'
  Write-Host '    8. Creo el acceso en el menú Inicio y la registro en Aplicaciones.'
  Write-Host ''
  Write-Host "  Se instala en:  $Destino" -ForegroundColor Gray
  Write-Host '  No inicia sesión por ti, no ve tus contraseñas, no guarda llaves y no gasta créditos.' -ForegroundColor Gray
  Write-Host '  Suele tardar de 3 a 10 minutos, según tu internet.' -ForegroundColor Gray
  Write-Host ''
  if (-not (Read-SiNo '¿Empezamos?' $true)) { throw (New-Object System.OperationCanceledException 'Instalación cancelada. No se cambió nada.') }

  # --- 1 ---
  Write-Paso 1 $TOTAL 'Reviso tu equipo'
  Update-Ruta
  $faltan = New-Object System.Collections.Generic.List[string]
  $nodeMayor = Get-VersionNode
  if ($nodeMayor -ge 22) { Write-Ok "Node.js $(((& node -v) | Out-String).Trim())" }
  elseif ($nodeMayor -gt 0) { Write-Falta "Node.js $(((& node -v) | Out-String).Trim()): se necesita la 22 o superior (la pide Hyperframes)"; $faltan.Add('OpenJS.NodeJS.LTS') }
  else { Write-Falta 'Node.js: no está instalado'; $faltan.Add('OpenJS.NodeJS.LTS') }
  if (Test-Comando 'git') { Write-Ok 'Git' } else { Write-Falta 'Git: no está instalado (Claude Code lo necesita en Windows)'; $faltan.Add('Git.Git') }
  if (Test-Comando 'ffmpeg') { Write-Ok 'FFmpeg' } else { Write-Falta 'FFmpeg: no está instalado (sirve para exportar el video)'; $faltan.Add('Gyan.FFmpeg') }

  # --- 2 ---
  Write-Paso 2 $TOTAL 'Instalo lo que falta'
  if ($faltan.Count -eq 0) {
    Write-Ok 'No falta nada, así que Windows no te pedirá permiso de administrador.'
  } elseif ($Prueba) {
    Write-Nota "(prueba) Se instalarían con winget: $($faltan -join ', ')"
  } else {
    Install-Requisitos $faltan.ToArray()
    Update-Ruta
    $nodeMayor = Get-VersionNode
    if ($faltan.Contains('OpenJS.NodeJS.LTS')) { if ($nodeMayor -ge 22) { Write-Ok "Node.js $(((& node -v) | Out-String).Trim())" } else { Write-Falta 'Node.js no quedó instalado' } }
    if ($faltan.Contains('Git.Git')) { if (Test-Comando 'git') { Write-Ok 'Git' } else { Write-Falta 'Git no quedó instalado. Instálalo después con:  winget install Git.Git' } }
    if ($faltan.Contains('Gyan.FFmpeg')) { if (Test-Comando 'ffmpeg') { Write-Ok 'FFmpeg' } else { Write-Falta 'FFmpeg no quedó instalado. Instálalo después con:  winget install Gyan.FFmpeg' } }
  }
  if ((Get-VersionNode) -lt 22) {
    throw 'Sin Node.js 22 o superior no puedo instalar la app. Instálalo desde https://nodejs.org (versión LTS) y vuelve a abrir el instalador.'
  }
  if (-not (Test-Comando 'npm')) { throw 'Node.js está instalado pero no encuentro npm. Reinstala Node.js desde https://nodejs.org y vuelve a abrir el instalador.' }

  # --- 3 ---
  Write-Paso 3 $TOTAL 'Copio la app'
  if ($reparar) {
    if (-not (Stop-ServidorDe $Destino)) {
      throw 'TAMO CREATOR está abierto y tiene una producción o una generación en curso (o no respondió). Espera a que termine, ciérralo y vuelve a abrir el instalador.'
    }
    Write-Marca $Destino $version 'instalando'
    Write-Ok "Ya está en su lugar ($Destino). Reviso y reparo lo demás."
  } else {
    Initialize-Destino $Destino $version
    # proyectos y node_modules van por nombre: así robocopy no entra a ellas ni borra nada adentro.
    $robocopy = Join-Path $env:SystemRoot 'System32\robocopy.exe'
    & $robocopy $origen $Destino /MIR /XJ /XD proyectos node_modules (Join-Path $Destino 'skills\local') /XF .env $script:NombreMarca /R:2 /W:2 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "No se pudo copiar la app a $Destino (robocopy terminó con el código $LASTEXITCODE)." }
    Write-Ok "Copiada a $Destino"
  }
  New-Item -ItemType Directory -Force -Path (Join-Path $Destino 'proyectos') | Out-Null

  # --- 4 ---
  Write-Paso 4 $TOTAL 'Instalo sus piezas, Hyperframes incluido'
  Write-Nota 'Las descarga de npm (ya instaladas ocupan unos 150 MB). Suele tardar de 1 a 4 minutos: no cierres esta ventana.'
  Push-Location -LiteralPath $Destino
  try { & npm ci --no-audit --no-fund --loglevel=error; $ok = ($LASTEXITCODE -eq 0) } finally { Pop-Location }
  if (-not $ok) { throw 'npm no pudo instalar las piezas de la app. Revisa tu conexión a internet y vuelve a abrir el instalador.' }
  $hf = Join-Path $Destino 'node_modules\hyperframes\package.json'
  if (-not (Test-Path -LiteralPath $hf)) { throw 'Hyperframes no quedó instalado. Vuelve a abrir el instalador.' }
  Write-Ok "Hyperframes $((Get-Content -LiteralPath $hf -Raw -Encoding UTF8 | ConvertFrom-Json).version)"

  # --- 5 ---
  Write-Paso 5 $TOTAL 'Preparo el navegador con el que Hyperframes exporta'
  if ($Prueba) {
    Write-Nota '(prueba) Se omite: descargaría el navegador si falta.'
  } else {
    Write-Nota 'Si no lo tienes, se descarga (la primera vez puede tardar unos minutos).'
    Push-Location -LiteralPath $Destino
    try { & npx --no-install hyperframes browser ensure; $ok = ($LASTEXITCODE -eq 0) } finally { Pop-Location }
    if ($ok) { Write-Ok 'Listo' } else { Write-Falta 'No quedó listo. Hyperframes lo intentará otra vez la primera vez que exportes.' }
  }

  # --- 6 ---
  Write-Paso 6 $TOTAL 'Programas oficiales de tus cuentas'
  $programas = @(
    [pscustomobject]@{ Clave = 'claude'; Nombre = 'Claude Code'; De = 'Anthropic'; Paquete = '@anthropic-ai/claude-code'; Nota = '' },
    [pscustomobject]@{ Clave = 'codex'; Nombre = 'Codex'; De = 'OpenAI'; Paquete = '@openai/codex'; Nota = '' },
    [pscustomobject]@{ Clave = 'higgsfield'; Nombre = 'Higgsfield'; De = 'Higgsfield'; Paquete = '@higgsfield/cli'; Nota = ' (solo si vas a usar IA generativa)' }
  )
  foreach ($p in $programas) {
    $p | Add-Member -NotePropertyName Esta -NotePropertyValue (Test-Comando $p.Clave)
    if ($p.Esta) { Write-Ok "$($p.Nombre): ya lo tienes" } else { Write-Falta "$($p.Nombre): no está instalado" }
  }
  $elegidos = @()
  $faltanProgramas = @($programas | Where-Object { -not $_.Esta })
  if ($Agentes) {
    $pedidos = @($Agentes | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ })
    $elegidos = @($faltanProgramas | Where-Object { $pedidos -contains $_.Clave })
  } elseif ($faltanProgramas.Count -and -not $script:SinPreguntas) {
    $sinAgente = -not @($programas | Where-Object { $_.Esta -and $_.Clave -in 'claude', 'codex' }).Count
    if ($sinAgente) { Write-Nota 'Necesitas al menos uno de los dos agentes: Claude Code o Codex.' }
    Write-Nota 'Se instalan con npm desde su fuente oficial. Iniciar sesión lo haces después, desde la app.'
    foreach ($p in $faltanProgramas) {
      if (Read-SiNo "¿Instalo $($p.Nombre), de $($p.De)$($p.Nota)?" ($sinAgente -and $p.Clave -eq 'claude')) { $elegidos += $p }
    }
  }
  foreach ($p in $elegidos) {
    Write-Nota "Instalando $($p.Nombre)…"
    & npm install -g $p.Paquete --no-audit --no-fund --loglevel=error
    $ok = ($LASTEXITCODE -eq 0)
    Update-Ruta
    if ($ok -and (Test-Comando $p.Clave)) { Write-Ok "$($p.Nombre) instalado" }
    else { Write-Falta "$($p.Nombre) no quedó instalado. Puedes hacerlo después: la app te dice cómo en «Cuentas»." }
  }

  # --- 7 ---
  Write-Paso 7 $TOTAL 'Skills para Claude Code y Codex (no toco las que ya tengas)'
  & node (Join-Path $Destino 'scripts\instalar-skills.mjs')
  if ($LASTEXITCODE -ne 0) { Write-Falta 'No se pudieron instalar todas. Puedes reintentar después con:  npm run instalar-skills' }

  # --- 8 ---
  Write-Paso 8 $TOTAL 'Acceso en el menú Inicio y registro en Aplicaciones'
  if ($Prueba) {
    Write-Nota '(prueba) Se omiten los accesos y el registro.'
  } else {
    $crear = $true
    $ajenos = @(Get-AccesosAjenos $Destino)
    if ($ajenos.Count) {
      Write-Nota 'Ya tienes un acceso «TAMO CREATOR» que abre otra copia de la app:'
      foreach ($a in $ajenos) { Write-Nota "  $($a.Acceso)" }
      $crear = Read-SiNo '¿Lo cambio para que abra esta instalación?' $true
    }
    if ($crear) {
      try { & (Join-Path $Destino 'scripts\crear-acceso.ps1') 6>$null | Out-Null; Write-Ok 'Menú Inicio y escritorio: TAMO CREATOR, con su logotipo' }
      catch { Write-Falta "No se pudo crear el acceso: $($_.Exception.Message)" }
    } else {
      Write-Nota 'Dejé el acceso como estaba.'
    }
    try { Register-Desinstalador $Destino $version; Write-Ok 'Aparece en Configuración > Aplicaciones; desde ahí se desinstala' }
    catch { Write-Falta "No se pudo registrar en Aplicaciones: $($_.Exception.Message)" }
  }
  Write-Marca $Destino $version 'lista'

  Write-Host ''
  Write-Host '  Listo: TAMO CREATOR quedó instalado.' -ForegroundColor DarkYellow
  Write-Nota "Carpeta:        $Destino"
  Write-Nota "Tus proyectos:  $(Join-Path $Destino 'proyectos')"
  Write-Nota 'Para abrirla:   tecla Windows, escribe TAMO CREATOR y da Enter.'
  Write-Nota 'Primero verás «Antes de empezar». Después ve a «Cuentas» e inicia sesión con tus cuentas.'
  if (-not $Prueba) {
    Write-Nota 'La abro ahora…'
    Start-Process -FilePath $ps -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $Destino 'scripts\abrir.ps1')`"" -WindowStyle Hidden
  }
} catch [System.OperationCanceledException] {
  Write-Host "`n  $($_.Exception.Message)" -ForegroundColor Yellow
  $codigo = 2
} catch {
  Write-Host "`n  No se pudo terminar la instalación." -ForegroundColor Red
  Write-Host "  $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "  El registro de lo que pasó quedó en: $registro" -ForegroundColor Gray
  $codigo = 1
} finally {
  try { Stop-Transcript | Out-Null } catch { }
  if (-not $Si) { Write-Host ''; [void](Read-Host '  Presiona Enter para cerrar esta ventana') }
}
exit $codigo
