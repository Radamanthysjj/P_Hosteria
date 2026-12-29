# HSL - Windows PowerShell 5.1+; no administrator rights or external modules required.
[CmdletBinding()]
param([switch]$Diagnostico, [switch]$CambiarRespaldos)
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot
$env:PYTHONUTF8 = '1'
$env:PYTHONDONTWRITEBYTECODE = '1'
$url = 'http://localhost:8081'
$script:PythonExe = $null
$script:PythonPrefix = @()
$script:PythonExit = -1

function Test-PythonCandidate([string]$Path, [switch]$Launcher) {
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    # Do not execute Microsoft Store aliases from the user's WindowsApps directory.
    if ($env:LOCALAPPDATA -and $Path.StartsWith((Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps'), [StringComparison]::OrdinalIgnoreCase)) { return $false }
    $p = $null
    try {
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $Path
        $psi.Arguments = '-c "import sys, ssl, pathlib, http.server; sys.exit(0 if sys.version_info >= (3,8) else 1)"'
        if ($Launcher) { $psi.Arguments = '-3 ' + $psi.Arguments }
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        $p = [System.Diagnostics.Process]::Start($psi)
        if (-not $p.WaitForExit(10000)) { $p.Kill(); return $false }
        return ($p.ExitCode -eq 0)
    } catch { return $false }
    finally { if ($null -ne $p) { $p.Dispose() } }
}

function Find-Python {
    $direct = @()
    $launchers = @()
    if ($env:HSL_PYTHON_EXE) { $direct += $env:HSL_PYTHON_EXE }
    # Read newly installed PATH entries without requiring a reboot or changing system settings.
    $env:Path = (@($env:Path, [Environment]::GetEnvironmentVariable('Path','Machine'), [Environment]::GetEnvironmentVariable('Path','User')) | Where-Object { $_ }) -join ';'
    foreach ($name in @('python.exe','python3.exe')) {
        $direct += @(Get-Command $name -CommandType Application -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
    }
    # Official Python installers register PEP 514 paths, including installations without PATH.
    foreach ($root in @('HKCU:\Software\Python\PythonCore','HKLM:\Software\Python\PythonCore','HKLM:\Software\WOW6432Node\Python\PythonCore')) {
        foreach ($key in @(Get-ChildItem -LiteralPath $root -ErrorAction SilentlyContinue)) {
            $install = Get-Item -LiteralPath ($key.PSPath + '\InstallPath') -ErrorAction SilentlyContinue
            if ($null -ne $install) {
                $exe = $install.GetValue('ExecutablePath')
                if ($exe) { $direct += [string]$exe }
                $dir = $install.GetValue('')
                if ($dir) { $direct += Join-Path ([string]$dir) 'python.exe' }
            }
        }
    }
    $roots = @()
    if ($env:LOCALAPPDATA) { $roots += Join-Path $env:LOCALAPPDATA 'Programs\Python' }
    foreach ($dir in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, ($env:SystemDrive + '\'))) { if ($dir) { $roots += $dir } }
    foreach ($root in ($roots | Select-Object -Unique)) {
        $direct += @(Get-ChildItem -LiteralPath $root -Directory -Filter 'Python*' -ErrorAction SilentlyContinue | Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'python.exe' })
    }
    foreach ($candidate in ($direct | Where-Object { $_ } | Select-Object -Unique)) {
        if (Test-PythonCandidate $candidate) { $script:PythonExe = $candidate; $script:PythonPrefix = @(); return $true }
    }
    $launchers += @(Get-Command py.exe -CommandType Application -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
    if ($env:WINDIR) { $launchers += Join-Path $env:WINDIR 'py.exe' }
    if ($env:LOCALAPPDATA) { $launchers += Join-Path $env:LOCALAPPDATA 'Programs\Python\Launcher\py.exe' }
    foreach ($candidate in ($launchers | Where-Object { $_ } | Select-Object -Unique)) {
        if (Test-PythonCandidate $candidate -Launcher) { $script:PythonExe = $candidate; $script:PythonPrefix = @('-3'); return $true }
    }
    return $false
}

function Invoke-HslPython([string]$File) {
    $prefix = $script:PythonPrefix
    & $script:PythonExe @prefix (Join-Path $PSScriptRoot $File)
    $script:PythonExit = $LASTEXITCODE
}

function Fail([string]$Message) { throw $Message }
function Wait-HslHttp([string]$Address, [switch]$Backend) {
    $deadline = [DateTime]::UtcNow.AddSeconds(120)
    do {
        try {
            $response = Invoke-WebRequest -Uri $Address -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
            if ($response.StatusCode -eq 200) {
                if (-not $Backend) { return $true }
                $body = $response.Content | ConvertFrom-Json -ErrorAction Stop
                if ($body.ok -eq $true) { return $true }
            }
        } catch { }
        Start-Sleep -Seconds 2
    } while ([DateTime]::UtcNow -lt $deadline)
    return $false
}

try {
    $version = (Get-Content -LiteralPath 'frontend/package.json' -Raw -ErrorAction Stop | ConvertFrom-Json).version
    Write-Host "HSL Hosteria $version - Iniciador Windows revision 3" -ForegroundColor Cyan
    Write-Host "Carpeta: $PSScriptRoot"
    $pythonOk = Find-Python
    if ($pythonOk) {
        Write-Host "[OK] Python verificado: $script:PythonExe" -ForegroundColor Green
        $prefix = $script:PythonPrefix
        & $script:PythonExe @prefix --version
    } else {
        Write-Host '[ERROR] No se encontro un Python 3.8+ ejecutable (PATH, registro, carpetas habituales y py).' -ForegroundColor Red
        Write-Host 'Instala Python desde https://www.python.org/downloads/windows/ o indica su ruta completa con HSL_PYTHON_EXE.'
    }
    if ($CambiarRespaldos) {
        if (-not $pythonOk) { exit 1 }
        Invoke-HslPython 'CAMBIAR_CARPETA_RESPALDOS.py'
        exit $script:PythonExit
    }
    $docker = Get-Command docker.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
    if (-not $docker -and $env:ProgramFiles) {
        $candidate = Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { $docker = $candidate }
    }
    $dockerOk = $false
    if ($docker) {
        & $docker --version
        $clientOk = ($LASTEXITCODE -eq 0)
        & $docker compose version
        $composeOk = ($LASTEXITCODE -eq 0)
        $engine = & $docker info --format '{{.OSType}}' 2>$null
        $engineOk = ($LASTEXITCODE -eq 0)
        $dockerOk = $clientOk -and $composeOk -and $engineOk -and (($engine -join '').Trim() -eq 'linux')
        if (-not $composeOk) { Write-Host '[ERROR] Docker Compose v2 no esta disponible.' -ForegroundColor Red }
        if (-not $engineOk) { Write-Host '[ERROR] Abre Docker Desktop y espera a que el motor este listo. Verifica WSL 2 si Docker lo solicita.' -ForegroundColor Red }
        elseif (($engine -join '').Trim() -ne 'linux') { Write-Host '[ERROR] Docker debe usar contenedores Linux.' -ForegroundColor Red }
        if ($dockerOk) { Write-Host '[OK] Docker y Compose disponibles; motor Linux activo.' -ForegroundColor Green }
    } else { Write-Host '[ERROR] Docker CLI no encontrado. Instala o abre Docker Desktop.' -ForegroundColor Red }

    $composeFile = Test-Path -LiteralPath 'docker-compose.yml' -PathType Leaf
    if (-not $composeFile) { Write-Host '[ERROR] Falta docker-compose.yml. Extrae el ZIP completo.' -ForegroundColor Red }
    $status = -1
    if ($pythonOk) {
        Invoke-HslPython 'verificar_instalacion.py'
        $status = $script:PythonExit
    }
    # Refuse a fresh setup when the known project has persisted data or containers.
    $previous = $false
    if ($dockerOk -and $status -eq 10) {
        $projects = @('hsl_hosteria_v190')
        if ($env:COMPOSE_PROJECT_NAME) { $projects += $env:COMPOSE_PROJECT_NAME }
        foreach ($project in ($projects | Select-Object -Unique)) {
            $volumes = @(& $docker volume ls --format '{{.Name}}')
            if ($LASTEXITCODE -ne 0) { Fail 'No se pudo comprobar si existen datos anteriores. No se iniciara el asistente.' }
            $labeled = @(& $docker volume ls --filter "label=com.docker.compose.project=$project" --format '{{.Name}}')
            if ($LASTEXITCODE -ne 0) { Fail 'No se pudieron consultar los volumenes del proyecto.' }
            $containers = @(& $docker ps -a --filter "label=com.docker.compose.project=$project" --format '{{.Names}}')
            if ($LASTEXITCODE -ne 0) { Fail 'No se pudieron consultar los contenedores del proyecto.' }
            if ($volumes -contains "${project}_mysql_data" -or $volumes -contains "${project}_uploads_data" -or $labeled.Count -gt 0 -or $containers.Count -gt 0) { $previous = $true }
        }
        if ($previous) { Write-Host '[ERROR] Existe una instalacion anterior y falta .env. Recupera el .env original y setup/ de esa instalacion. No se generaran claves nuevas.' -ForegroundColor Red }
    }
    if ($Diagnostico) {
        $configOk = $true
        if ($dockerOk -and $composeFile -and ($status -in @(0,11))) {
            & $docker compose config --quiet
            $configOk = ($LASTEXITCODE -eq 0)
            if (-not $configOk) { Write-Host '[ERROR] Docker Compose no pudo validar .env y docker-compose.yml.' -ForegroundColor Red }
        }
        Write-Host 'Diagnostico terminado. No se construyeron contenedores ni se cambiaron credenciales.'
        if ($pythonOk -and $dockerOk -and $composeFile -and $configOk -and ($status -in @(0,10,11)) -and -not $previous) { exit 0 }
        exit 1
    }
    if (-not $pythonOk -or -not $dockerOk -or -not $composeFile -or $previous) { Fail 'Corrige los requisitos indicados antes de iniciar el sistema.' }
    if ($status -eq 10) {
        Write-Host 'Instalacion nueva: abriendo el asistente local de configuracion.'
        Invoke-HslPython 'asistente_web.py'
        if ($script:PythonExit -ne 0) { Fail 'No se completo el asistente de configuracion.' }
        Invoke-HslPython 'verificar_instalacion.py'
        $status = $script:PythonExit
    }
    if ($status -notin @(0,11)) { Fail 'Configuracion incompleta. No se sobrescribiran credenciales existentes.' }
    Invoke-HslPython 'VERIFICAR_DESTINO_RESPALDOS.py'
    if ($script:PythonExit -ne 0) { Fail 'La carpeta de respaldos no esta disponible. Conecta el disco o usa CAMBIAR_CARPETA_RESPALDOS_WINDOWS.bat.' }
    & $docker compose config --quiet
    if ($LASTEXITCODE -ne 0) { Fail 'Docker Compose no pudo validar la configuracion. Revisa .env y docker-compose.yml sin compartir claves.' }
    Write-Host 'Construyendo e iniciando HSL Hosteria...'
    & $docker compose up --build -d
    if ($LASTEXITCODE -ne 0) { & $docker compose ps; Fail 'Fallo la construccion o inicio. Revisa el error anterior. No borres volumenes.' }
    & $docker compose ps
    $frontend = @(& $docker compose ps -q frontend)
    if ($LASTEXITCODE -ne 0 -or $frontend.Count -eq 0) { Fail 'El frontend no fue creado.' }
    if (-not (Wait-HslHttp $url)) { Fail 'El frontend no responde en http://localhost:8081. Revisa docker compose ps.' }
    if (-not (Wait-HslHttp "$url/api/estado" -Backend)) { Fail 'El backend no responde correctamente. Revisa docker compose ps y los registros del backend localmente.' }
    Write-Host "[OK] Sistema disponible: $url" -ForegroundColor Green
    Start-Process $url -ErrorAction SilentlyContinue
    exit 0
} catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'No elimines .env, setup/ ni los volumenes de Docker. Puedes ejecutar DIAGNOSTICO_INSTALACION_WINDOWS.bat.'
    exit 1
}
