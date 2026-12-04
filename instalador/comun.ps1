# TAMO CREATOR · lo que comparten el instalador y el desinstalador.
# No se corre solo: lo cargan instalar.ps1 y desinstalar.ps1.

$script:ClaveDesinstalar = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\TAMO CREATOR'
# La marca que deja el instalador. Sin ella no se reemplaza ni se borra nada en una carpeta.
$script:NombreMarca = '.tamo-instalacion.json'
$script:SinPreguntas = $false

function Write-Paso([int]$n, [int]$total, [string]$texto) { Write-Host "`n  $n/$total  $texto" -ForegroundColor DarkYellow }
function Write-Ok([string]$texto) { Write-Host "       [ok] $texto" -ForegroundColor Green }
function Write-Falta([string]$texto) { Write-Host "       [--] $texto" -ForegroundColor Yellow }
function Write-Nota([string]$texto) { Write-Host "            $texto" -ForegroundColor Gray }

function Read-SiNo([string]$pregunta, [bool]$porDefecto) {
  if ($script:SinPreguntas) { return $porDefecto }
  $opciones = if ($porDefecto) { '[S/n]' } else { '[s/N]' }
  while ($true) {
    $r = ([string](Read-Host "            $pregunta $opciones")).Trim().ToLowerInvariant()
    if ($r -eq '') { return $porDefecto }
    if ($r -in 's', 'si', 'sí', 'y', 'yes') { return $true }
    if ($r -in 'n', 'no') { return $false }
  }
}

function Test-Comando([string]$nombre) { return [bool](Get-Command $nombre -ErrorAction SilentlyContinue) }

function Get-VersionNode {
  if (-not (Test-Comando 'node')) { return 0 }
  try { return [int](((& node -v) | Out-String).Trim() -replace '^v(\d+)\..*$', '$1') } catch { return 0 }
}

# Junta el PATH de esta ventana con el de Windows, para ver lo que se acaba de instalar sin reiniciar.
function Update-Ruta {
  $partes = @($env:Path, [Environment]::GetEnvironmentVariable('Path', 'Machine'), [Environment]::GetEnvironmentVariable('Path', 'User'))
  $extra = @(
    (Join-Path $env:ProgramFiles 'nodejs'), (Join-Path $env:APPDATA 'npm'), (Join-Path $env:ProgramFiles 'Git\cmd'),
    (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links'), (Join-Path $env:ProgramFiles 'WinGet\Links')
  )
  $lista = New-Object System.Collections.Generic.List[string]
  foreach ($d in (($partes -join ';') -split ';')) {
    $d = [Environment]::ExpandEnvironmentVariables([string]$d).Trim()
    if ($d -and -not $lista.Contains($d)) { $lista.Add($d) }
  }
  # Las carpetas conocidas se agregan solo si existen. Algunas entradas del PATH no dejan ni revisarlas
  # (por ejemplo, la de systemprofile): por eso cada revisión va aparte y un error no detiene nada.
  foreach ($d in $extra) {
    $hay = $false
    try { $hay = Test-Path -LiteralPath $d -ErrorAction SilentlyContinue } catch { }
    if ($hay -and -not $lista.Contains($d)) { $lista.Add($d) }
  }
  $env:Path = $lista -join ';'
}

function Get-Puerto([string]$raiz) {
  $archivo = Join-Path $raiz '.env'
  if (Test-Path -LiteralPath $archivo) {
    $m = Select-String -LiteralPath $archivo -Pattern '^\s*PUERTO\s*=\s*(\d+)' | Select-Object -First 1
    if ($m) { return [int]$m.Matches[0].Groups[1].Value }
  }
  return 5180
}

# Los servidores de ESTA copia de la app (el lanzador los arranca con su ruta completa).
function Get-ServidoresDe([string]$raiz) {
  $servidor = Join-Path $raiz 'server\index.mjs'
  return @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($servidor, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
}

# $true solo si el servidor CONFIRMA que no hay producción ni generaciones de Higgsfield en curso.
function Test-ServidorLibre([int]$puerto) {
  try {
    $e = Invoke-RestMethod -Uri "http://127.0.0.1:$puerto/api/ejecucion" -TimeoutSec 5 -ErrorAction Stop
    return ($e -is [System.Management.Automation.PSCustomObject]) -and ($null -ne $e.PSObject.Properties['activa']) -and
      ($null -eq $e.activa) -and ($e.generando -is [bool]) -and (-not $e.generando)
  } catch { return $false }
}

# Detiene el servidor de esta copia, solo si confirma que está libre. Ante cualquier duda, no se toca.
# Devuelve $true si ya no queda ninguno corriendo.
function Stop-ServidorDe([string]$raiz) {
  $procesos = Get-ServidoresDe $raiz
  if ($procesos.Count -eq 0) { return $true }
  foreach ($p in $procesos) {
    $puerto = @(Get-NetTCPConnection -OwningProcess $p.ProcessId -State Listen -ErrorAction SilentlyContinue |
      Where-Object { $_.LocalAddress -eq '127.0.0.1' } | ForEach-Object { [int]$_.LocalPort } | Sort-Object) | Select-Object -First 1
    if (-not $puerto) { $puerto = Get-Puerto $raiz }
    if (-not (Test-ServidorLibre $puerto)) { return $false }
  }
  $taskkill = Join-Path $env:SystemRoot 'System32\taskkill.exe'
  foreach ($p in $procesos) { Start-Process -FilePath $taskkill -ArgumentList "/PID $($p.ProcessId) /T /F" -WindowStyle Hidden -Wait }
  for ($i = 0; $i -lt 20; $i++) {
    if ((Get-ServidoresDe $raiz).Count -eq 0) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return $false
}

function Write-Marca([string]$raiz, [string]$version, [string]$estado) {
  $datos = [ordered]@{ app = 'TAMO CREATOR'; version = $version; estado = $estado; fecha = (Get-Date).ToString('s') }
  [IO.File]::WriteAllText((Join-Path $raiz $script:NombreMarca), ($datos | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))
}

# Accesos «TAMO CREATOR» del menú Inicio y del escritorio que hoy abren OTRA copia de la app.
function Get-AccesosAjenos([string]$raiz) {
  $lanzador = Join-Path $raiz 'scripts\abrir.ps1'
  $shell = New-Object -ComObject WScript.Shell
  foreach ($a in @((Join-Path ([Environment]::GetFolderPath('Programs')) 'TAMO CREATOR.lnk'), (Join-Path ([Environment]::GetFolderPath('Desktop')) 'TAMO CREATOR.lnk'))) {
    if (-not (Test-Path -LiteralPath $a)) { continue }
    $argumentos = [string]$shell.CreateShortcut($a).Arguments
    if ($argumentos.IndexOf($lanzador, [StringComparison]::OrdinalIgnoreCase) -lt 0) { [pscustomobject]@{ Acceso = $a; Argumentos = $argumentos } }
  }
}

# La entrada de Configuración > Aplicaciones, para desinstalar como cualquier programa. Solo para tu usuario.
function Register-Desinstalador([string]$raiz, [string]$version, [string]$clave = $script:ClaveDesinstalar) {
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $bytes = 0
  foreach ($item in @(Get-ChildItem -LiteralPath $raiz -Force | Where-Object { $_.Name -ne 'proyectos' })) {
    if ($item.PSIsContainer) { $bytes += [long](Get-ChildItem -LiteralPath $item.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum }
    else { $bytes += $item.Length }
  }
  if (-not (Test-Path -LiteralPath $clave)) { New-Item -Path $clave -Force | Out-Null }
  $textos = [ordered]@{
    DisplayName     = 'TAMO CREATOR'
    DisplayVersion  = $version
    Publisher       = 'TAMO STUDIO'
    DisplayIcon     = (Join-Path $raiz 'public\tamo-creator.ico')
    InstallLocation = $raiz
    UninstallString = "`"$ps`" -NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $raiz 'instalador\desinstalar.ps1')`""
    URLInfoAbout    = 'https://github.com/smoreno826/tamo-creator'
    InstallDate     = (Get-Date).ToString('yyyyMMdd')
  }
  foreach ($k in $textos.Keys) { New-ItemProperty -LiteralPath $clave -Name $k -Value $textos[$k] -PropertyType String -Force | Out-Null }
  foreach ($k in 'NoModify', 'NoRepair') { New-ItemProperty -LiteralPath $clave -Name $k -Value 1 -PropertyType DWord -Force | Out-Null }
  New-ItemProperty -LiteralPath $clave -Name 'EstimatedSize' -Value ([int][Math]::Ceiling($bytes / 1KB)) -PropertyType DWord -Force | Out-Null
}

# Quita la entrada solo si es la de esta copia.
function Unregister-Desinstalador([string]$raiz, [string]$clave = $script:ClaveDesinstalar) {
  if (-not (Test-Path -LiteralPath $clave)) { return }
  $donde = [string](Get-ItemProperty -LiteralPath $clave -ErrorAction SilentlyContinue).InstallLocation
  if ([string]::Equals($donde.TrimEnd('\'), $raiz.TrimEnd('\'), [StringComparison]::OrdinalIgnoreCase)) { Remove-Item -LiteralPath $clave -Recurse -Force }
}

# Borra un archivo o una carpeta que esté DENTRO de la instalación.
# Las carpetas se borran con «rd», que quita un enlace sin entrar a lo que hay del otro lado.
function Remove-Arbol([string]$ruta, [string]$raiz) {
  $r = [IO.Path]::GetFullPath($ruta).TrimEnd('\')
  $b = [IO.Path]::GetFullPath($raiz).TrimEnd('\')
  if (-not $r.StartsWith($b + '\', [StringComparison]::OrdinalIgnoreCase)) { throw "No borro algo fuera de la instalación: $r" }
  if (-not (Test-Path -LiteralPath $r)) { return }
  if (-not (Get-Item -LiteralPath $r -Force).PSIsContainer) { Remove-Item -LiteralPath $r -Force; return }
  $cmd = Join-Path $env:SystemRoot 'System32\cmd.exe'
  Start-Process -FilePath $cmd -ArgumentList "/d /c rd /s /q `"$r`"" -WindowStyle Hidden -Wait
  if (Test-Path -LiteralPath $r) { throw "No se pudo borrar por completo: $r (¿algún programa lo tiene abierto?)" }
}
