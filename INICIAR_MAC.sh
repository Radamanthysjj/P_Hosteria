#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
URL="http://localhost:8081"
echo "HSL Hostería 1.16.8 — Iniciando en ${URL}"
if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR: Necesitás Python 3 para verificar la instalación y ejecutar el asistente inicial."
  exit 1
fi
estado=0
python3 verificar_instalacion.py || estado=$?
if [[ "$estado" == "10" ]]; then
  echo "Abriendo la configuración inicial del administrador y Gmail..."
  python3 asistente_web.py || exit 1
  estado=0
  python3 verificar_instalacion.py || estado=$?
  if [[ "$estado" != "0" && "$estado" != "11" ]]; then
    echo "ERROR: El asistente no completó correctamente la configuración."
    exit 1
  fi
elif [[ "$estado" == "11" ]]; then
  echo "El asistente se completó; falta iniciar el backend para crear la cuenta administradora."
elif [[ "$estado" != "0" ]]; then
  echo "ERROR: Configuración incompleta o inconsistente. No se generarán nuevas claves."
  exit 1
fi
if [[ ! -f .env ]]; then echo "ERROR: El asistente no generó .env"; exit 1; fi
python3 VERIFICAR_DESTINO_RESPALDOS.py || exit 1
if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "ERROR: Docker Desktop no esta iniciado o Docker no esta disponible."
  exit 1
fi
if [[ ! -f docker-compose.yml ]]; then
  echo "ERROR: No se encontro docker-compose.yml en $(pwd)"
  exit 1
fi
if ! docker compose config --quiet; then
  echo "ERROR: docker-compose.yml o .env contienen errores."
  exit 1
fi
if ! docker compose up --build -d; then
  echo "ERROR: Docker no pudo construir o iniciar el sistema. Ultimos registros:"
  docker compose ps || true
  docker compose logs --tail=80 || true
  exit 1
fi
echo "Estado de los servicios:"
docker compose ps
frontend_id="$(docker compose ps -q frontend)"
if [[ -z "$frontend_id" ]] || [[ "$(docker inspect -f '{{.State.Running}}' "$frontend_id" 2>/dev/null)" != "true" ]]; then
  echo "ERROR: El frontend no esta ejecutandose."
  docker compose logs --tail=80 frontend || true
  exit 1
fi
# Evita anunciar exito cuando Nginx aun no responde.
ready=0
for i in $(seq 1 30); do
  if curl --silent --fail --output /dev/null "$URL"; then ready=1; break; fi
  sleep 2
done
if [[ "$ready" != "1" ]]; then
  echo "ERROR: El frontend no responde en $URL. Diagnostico:"
  docker compose ps
  docker compose logs --tail=80 frontend backend mysql
  exit 1
fi
# No anunciar instalación terminada si solo está disponible Nginx:
# el backend debe haber inicializado MySQL y creado/verificado el administrador.
backend_ready=0
for i in $(seq 1 30); do
  if curl --silent --fail --output /dev/null "$URL/api/estado"; then backend_ready=1; break; fi
  sleep 2
done
if [[ "$backend_ready" != "1" ]]; then
  echo "ERROR: La interfaz está disponible, pero el backend no completó su configuración."
  echo "Revisá los registros; no borres .env ni volúmenes para intentar repararlo."
  docker compose logs --tail=100 backend mysql
  exit 1
fi
echo "Sistema disponible: $URL"
if command -v open >/dev/null 2>&1; then open "$URL"; fi
