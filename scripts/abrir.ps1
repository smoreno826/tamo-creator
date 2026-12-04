# TAMO CREATOR - lanzador.
# Enciende el servidor local si no esta corriendo y abre la app en su propia ventana.
# Si quedo abierto un servidor de una version anterior, o el de OTRA copia de la app
# (por ejemplo, la instalada y la del repositorio), lo cambia por el de esta copia
# (nunca durante una produccion ni mientras se genera algo en Higgsfield).
# Lo usa el acceso directo del menu Inicio (ver scripts\crear-acceso.ps1).
#
#   -SinVentana   solo prepara el servidor, sin abrir la ventana (para pruebas)

param([switch]$SinVentana)
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
$raiz = Split-Path -Parent $PSScriptRoot
$puerto = 5180
$envFile = Join-Path $raiz '.env'
if (Test-Path -LiteralPath $envFile) {
  $m = Select-String -LiteralPath $envFile -Pattern '^\s*PUERTO\s*=\s*(\d+)' | Select-Object -First 1
  if ($m) { $puerto = [int]$m.Matches[0].Groups[1].Value }
}
$url = "http://localhost:$puerto"
$base = "http://127.0.0.1:$puerto"
# Con su ruta completa: asi se distingue el servidor de esta copia del de otra.
$servidor = Join-Path $raiz 'server\index.mjs'

function Responde {
  # Por IP y no por "localhost": en Windows PowerShell el nombre tarda ~2 s en resolverse y la revision daria falso.
  try { $r = Invoke-WebRequest -Uri "$base/favicon.svg" -UseBasicParsing -TimeoutSec 3; return $r.StatusCode -eq 200 } catch { return $false }
}

# Devuelve el proceso del servidor solo si es de TAMO CREATOR, quedo desactualizado (o es de otra copia)
# y no hay una produccion en curso.
function Get-ServidorViejo {
  $con = Get-NetTCPConnection -LocalPort $puerto -State Listen | Select-Object -First 1
  if (-not $con) { return $null }
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($con.OwningProcess)"
  if (-not $p -or $p.Name -ne 'node.exe' -or $p.CommandLine -notmatch 'server[\\/]index\.mjs') { return $null }
  # Arrancado con ruta completa (este lanzador lo hace asi) y de otra carpeta: es otra copia de la app.
  $otraCopia = ($p.CommandLine -match '[A-Za-z]:\\[^"]*\\server\\index\.mjs') -and ($p.CommandLine.IndexOf($servidor, [StringComparison]::OrdinalIgnoreCase) -lt 0)
  if (-not $otraCopia) {
    $archivos = @(Get-ChildItem -Path (Join-Path $raiz 'server') -Filter '*.mjs') + @(Get-Item -LiteralPath (Join-Path $raiz 'package.json'), (Join-Path $raiz 'src\data\opciones.js'))
    $ultimo = ($archivos | Measure-Object -Property LastWriteTime -Maximum).Maximum
    if (-not $ultimo -or $ultimo -le $p.CreationDate) { return $null }
  }
  # Solo se reinicia si el servidor CONFIRMA que no hay produccion ni generaciones de Higgsfield en curso.
  # Ante cualquier duda, no se toca.
  try {
    $e = Invoke-RestMethod -Uri "$base/api/ejecucion" -TimeoutSec 5 -ErrorAction Stop
    $confirma = ($e -is [System.Management.Automation.PSCustomObject]) -and ($null -ne $e.PSObject.Properties['activa']) -and ($null -eq $e.activa) -and ($e.generando -is [bool]) -and (-not $e.generando)
    if (-not $confirma) { return $null }
  } catch {
    # Las versiones anteriores no tienen esta consulta y responden 404. Con cualquier otro error, no se toca.
    if (-not $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 404) { return $null }
  }
  return $p
}

if (Responde) {
  $viejo = Get-ServidorViejo
  if ($viejo) {
    Stop-Process -Id $viejo.ProcessId -Force -Confirm:$false
    for ($i = 0; $i -lt 20 -and (Responde); $i++) { Start-Sleep -Milliseconds 250 }
  }
}

if (-not (Responde)) {
  $node = (Get-Command node).Source
  if (-not $node) {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show('No se encontro Node.js. Instalalo desde nodejs.org y vuelve a abrir TAMO CREATOR.', 'TAMO CREATOR') | Out-Null
    exit 1
  }
  if (-not (Test-Path -LiteralPath (Join-Path $raiz 'node_modules\hyperframes'))) {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npm install' -WorkingDirectory $raiz -Wait
  }
  Start-Process -FilePath $node -ArgumentList "`"$servidor`"" -WorkingDirectory $raiz -WindowStyle Hidden
  for ($i = 0; $i -lt 60 -and -not (Responde); $i++) { Start-Sleep -Milliseconds 500 }
}

if ($SinVentana) { if (Responde) { exit 0 } else { exit 1 } }

# Ventana propia (sin barra de direcciones) con Edge o Chrome; si no hay, el navegador predeterminado.
$navegadores = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$nav = $navegadores | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($nav) { Start-Process -FilePath $nav -ArgumentList "--app=$url" } else { Start-Process $url }
