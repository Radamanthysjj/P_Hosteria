# HSL Hosteria - habilitar acceso LAN a dispositivos moviles, Windows PowerShell 5+
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'HSL Hosteria | Acceso desde tabletas y celulares' -ForegroundColor Cyan
if (-not (Test-Path '.env')) {
  Write-Host 'No existe .env. Ejecuta primero INICIAR_WINDOWS.bat para configurar el sistema.' -ForegroundColor Red
  exit 1
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host 'No se encuentra Docker. Inicia Docker Desktop.' -ForegroundColor Red
  exit 1
}
$ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Where-Object {
  $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)' -and
  $_.IPAddress -notmatch '^169\.254\.' -and $_.InterfaceAlias -notmatch '(vEthernet|WSL|Docker|Loopback|VirtualBox|VMware|Tailscale|VPN)'
} | Sort-Object InterfaceAlias,IPAddress -Unique)
if ($ips.Count -eq 0) {
  Write-Host 'No se encontro una IPv4 privada de la red fisica. Comprueba Wi-Fi/Ethernet y ejecuta ipconfig.' -ForegroundColor Red
  exit 1
}
Write-Host ''
Write-Host 'Direcciones disponibles:'
for ($i=0; $i -lt $ips.Count; $i++) {
 Write-Host ("  {0}. {1}  ({2})" -f ($i+1),$ips[$i].IPAddress,$ips[$i].InterfaceAlias)
}
if ($ips.Count -eq 1) { $choice=1 } else {
  $entered=Read-Host 'Selecciona el numero de tu red Wi-Fi o Ethernet'
  $choice=0
  if (-not [int]::TryParse($entered,[ref]$choice) -or $choice -lt 1 -or $choice -gt $ips.Count) {
    Write-Host 'Opcion no valida.' -ForegroundColor Red; exit 1
  }
}
$ip=$ips[$choice-1].IPAddress
$url="http://${ip}:8081"
$envFile=Join-Path $PSScriptRoot '.env'
# No imprimir ni copiar secretos del archivo .env
$contents=[System.IO.File]::ReadAllText($envFile)
if ($contents -match '(?m)^APP_URL=') {
 $contents=[regex]::Replace($contents,'(?m)^APP_URL=.*$',('APP_URL='+$url))
} else { $contents=$contents.TrimEnd()+"`r`nAPP_URL=$url`r`n" }
[System.IO.File]::WriteAllText($envFile,$contents,[System.Text.UTF8Encoding]::new($false))
Write-Host "Direccion LAN configurada: $url" -ForegroundColor Green
Write-Host 'Revisando Docker Compose...'
& docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose invalido' }
Write-Host 'Iniciando sistema...'
& docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'Fallo la construccion o arranque de Docker' }
& docker compose ps
if ($LASTEXITCODE -ne 0) { throw 'Fallo al consultar estado de Docker' }
try {
 $response=Invoke-WebRequest -Uri 'http://127.0.0.1:8081/' -UseBasicParsing -TimeoutSec 8
 Write-Host ("Frontend local responde: HTTP {0}" -f $response.StatusCode) -ForegroundColor Green
} catch {
 Write-Host 'El frontend no responde todavia; consulta docker compose logs --tail=100 frontend backend' -ForegroundColor Yellow
}
Write-Host ''
Write-Host "En la tablet conectada a la misma red: $url" -ForegroundColor Cyan
Write-Host 'Si no abre, revisa que la red de Windows sea Privada y permita conexiones TCP 8081 desde la subred local.' -ForegroundColor Yellow
Write-Host 'ADVERTENCIA: HTTP no cifra las contrasenas. Utiliza esta modalidad solo para pruebas con datos ficticios.' -ForegroundColor Yellow
