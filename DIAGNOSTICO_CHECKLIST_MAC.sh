#!/usr/bin/env bash
# MWG9 - Diagnóstico de solo lectura de instalación limpia. No modifica datos.
set -euo pipefail
cd "$(dirname "$0")"
echo '==== Estado de contenedores ===='
docker compose ps
echo
echo '==== Salud de API ===='
if curl --fail --silent --show-error --max-time 8 http://127.0.0.1:4002/api/estado; then echo; else
  echo 'API no disponible. Revisar docker compose logs --tail=100 backend'
fi
echo
echo '==== Conteos de configuración y asignaciones ===='
docker compose exec -T mysql sh -lc '\nMYSQL_PWD="$MYSQL_PASSWORD" mysql --batch --raw --user="$MYSQL_USER" "$MYSQL_DATABASE" <<"SQL"\nSELECT "Sedes" AS concepto, COUNT(*) AS total FROM sedes\nUNION ALL SELECT "Areas checklist", COUNT(*) FROM areas\nUNION ALL SELECT "Items checklist activos", COUNT(*) FROM items_checklist WHERE activo=1\nUNION ALL SELECT "Empleados limpieza activos", COUNT(*) FROM personal WHERE activo=1 AND servicio="limpieza"\nUNION ALL SELECT "Turnos de hoy", COUNT(*) FROM turnos_diarios WHERE fecha=CURDATE()\nUNION ALL SELECT "Asignaciones activas de hoy", COUNT(*) FROM asignaciones_diarias WHERE fecha=CURDATE() AND activo=1\nUNION ALL SELECT "Chequeos registrados hoy", COUNT(*) FROM chequeos WHERE fecha=CURDATE();\nSQL\n'
echo
echo 'Si los turnos o asignaciones de hoy son 0, el portal de empleados no tendrá checklist para mostrar.'
echo 'Este diagnóstico NO crea datos ni verifica por sí solo la interfaz del celular.'
