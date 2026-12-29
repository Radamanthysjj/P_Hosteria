#!/bin/bash
# ═══════════════════════════════════════════════════════════
# Restaurar backup — Sistema de Limpieza Hospitalaria
# Uso: ./restaurar_backup.sh backups/hospital_backup_20260621_020000.sql.gz
# ═══════════════════════════════════════════════════════════

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/.env"

if [ -z "${1:-}" ]; then
  echo "Uso: $0 <archivo_backup.sql.gz>"
  echo ""
  echo "Backups disponibles:"
  ls -lh "$SCRIPT_DIR/backups/"hospital_backup_*.sql.gz 2>/dev/null || echo "  (ninguno encontrado)"
  exit 1
fi

ARCHIVO="$1"

if [ ! -f "$ARCHIVO" ]; then
  echo "ERROR: Archivo no encontrado: $ARCHIVO"
  exit 1
fi

echo "⚠️  ADVERTENCIA: Esto reemplazará TODOS los datos actuales con el backup."
echo "Archivo: $ARCHIVO"
echo ""
read -p "¿Confirmas la restauración? (escribe 'SI' para continuar): " CONFIRMA

if [ "$CONFIRMA" != "SI" ]; then
  echo "Restauración cancelada."
  exit 0
fi

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Iniciando restauración desde: $ARCHIVO"

# Descomprimir y restaurar
if zcat "$ARCHIVO" | docker exec -i hospital_mysql mysql \
  -u "$MYSQL_USER" \
  -p"$MYSQL_PASSWORD" \
  "$MYSQL_DATABASE"; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] ✓ Restauración completada exitosamente"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] ERROR: Falló la restauración"
  exit 1
fi
