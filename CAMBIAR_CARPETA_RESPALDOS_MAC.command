#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
python3 CAMBIAR_CARPETA_RESPALDOS.py
read -r -p 'Presioná ENTER para cerrar...' _ || true
