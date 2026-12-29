# MWG9 - Diagnostico de solo lectura. Abrir PowerShell en la carpeta del sistema.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host '==== Estado de contenedores ===='
docker compose ps
Write-Host '==== Salud API ===='
try { Invoke-RestMethod -Uri 'http://127.0.0.1:4002/api/estado' -TimeoutSec 8 | ConvertTo-Json } catch { Write-Warning 'API no disponible. Revisar logs backend.' }
Write-Host '==== Conteos de datos ===='
$sql = @'
SELECT 'Sedes' concepto, COUNT(*) total FROM sedes
UNION ALL SELECT 'Areas checklist', COUNT(*) FROM areas
UNION ALL SELECT 'Items checklist activos', COUNT(*) FROM items_checklist WHERE activo=1
UNION ALL SELECT 'Empleados limpieza activos', COUNT(*) FROM personal WHERE activo=1 AND servicio='limpieza'
UNION ALL SELECT 'Turnos de hoy', COUNT(*) FROM turnos_diarios WHERE fecha=CURDATE()
UNION ALL SELECT 'Asignaciones activas de hoy', COUNT(*) FROM asignaciones_diarias WHERE fecha=CURDATE() AND activo=1
UNION ALL SELECT 'Chequeos registrados hoy', COUNT(*) FROM chequeos WHERE fecha=CURDATE();
'@
$sql | docker compose exec -T mysql sh -lc 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --batch --raw -u "$MYSQL_USER" "$MYSQL_DATABASE"'
Write-Host 'Si no hay turnos ni asignaciones hoy, el empleado no vera checklist.'
