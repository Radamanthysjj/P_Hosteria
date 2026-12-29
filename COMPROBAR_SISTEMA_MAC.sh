#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
command -v docker >/dev/null || { echo 'ERROR: Docker no está disponible.' >&2; exit 1; }
echo '1/5 Verificando Compose'
docker compose config >/dev/null
echo '2/5 Compilando sin caché'
docker compose --progress plain build --no-cache
echo '3/5 Iniciando servicios (sin borrar volúmenes)'
docker compose up -d
printf '
4/5 Estado de servicios
'
docker compose ps
if [ "$(docker compose ps --status running --services | wc -l | tr -d ' ')" -lt 3 ]; then
  echo 'ERROR: faltan contenedores activos.' >&2
  docker compose logs --tail=70
  exit 1
fi
printf '
5/5 Comprobando HTTP
'
ok=0
for n in 1 2 3 4 5 6 7 8 9 10; do
  if curl --silent --fail --max-time 4 http://localhost:8081/ >/dev/null; then ok=1; break; fi
  sleep 3
done
if [ "$ok" -ne 1 ]; then
  echo 'ERROR: frontend inaccesible en http://localhost:8081' >&2
  docker compose logs --tail=80 frontend backend
  exit 1
fi
code=$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 5 http://localhost:8081/api/auth/me || true)
if [ "$code" != 401 ]; then
  echo "ERROR: la API protegida debería devolver 401 sin token; devolvió $code" >&2
  docker compose logs --tail=50 backend
  exit 1
fi
printf '
OK: frontend accesible y API exige autenticación.
'
echo 'Pruebas funcionales (formularios, adjuntos, importación, impresión, backup) siguen siendo manuales.'
