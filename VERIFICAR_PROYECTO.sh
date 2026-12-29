#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
echo 'Verificando archivos esenciales...'
for f in docker-compose.yml frontend/package.json frontend/src/components/Layout.jsx frontend/src/pages/AcercaSistema.jsx backend/package.json backend/src/index.js mysql/init.sql; do
  test -f "$f" || { echo "Falta: $f"; exit 1; }
done
echo 'Archivos esenciales presentes.'
if command -v docker >/dev/null 2>&1; then
  if test -f .env; then docker compose config --quiet && echo 'Configuración Docker válida.'; else echo 'Sin .env: la validación de Docker requiere configuración local.'; fi
else echo 'Docker no está disponible en este equipo.'; fi
