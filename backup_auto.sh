#!/bin/bash
# ═══════════════════════════════════════════════════════════
# Backup automático — Sistema de Limpieza Hospitalaria
# Se ejecuta cada noche a las 2:00 AM via cron
# ═══════════════════════════════════════════════════════════

set -euo pipefail

# ── Configuración ─────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/.env"

BACKUP_DIR="$SCRIPT_DIR/backups"
LOG_FILE="$BACKUP_DIR/backup.log"
FECHA=$(date +%Y%m%d_%H%M%S)
ARCHIVO="hospital_backup_$FECHA.sql.gz"
DIAS_RETENER=30

# ── Crear directorio si no existe ─────────────────────────
mkdir -p "$BACKUP_DIR"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"; }

log "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
log "Iniciando backup: $ARCHIVO"

# ── Verificar que MySQL está corriendo ────────────────────
if ! docker ps | grep -q hospital_mysql; then
  log "ERROR: El contenedor hospital_mysql no está corriendo"
  exit 1
fi

# ── Generar backup comprimido ─────────────────────────────
if docker exec hospital_mysql mysqldump \
  -u "$MYSQL_USER" \
  -p"$MYSQL_PASSWORD" \
  --single-transaction \
  --routines \
  --triggers \
  --add-drop-table \
  "$MYSQL_DATABASE" | gzip > "$BACKUP_DIR/$ARCHIVO"; then

  TAMANIO=$(du -sh "$BACKUP_DIR/$ARCHIVO" | cut -f1)
  log "✓ Backup generado exitosamente — Tamaño: $TAMANIO"
else
  log "ERROR: Falló la generación del backup"
  exit 1
fi

# ── Eliminar backups antiguos (más de 30 días) ────────────
ELIMINADOS=$(find "$BACKUP_DIR" -name "hospital_backup_*.sql.gz" -mtime +$DIAS_RETENER -delete -print | wc -l)
if [ "$ELIMINADOS" -gt 0 ]; then
  log "✓ Eliminados $ELIMINADOS backup(s) antiguos (>$DIAS_RETENER días)"
fi

# ── Resumen ───────────────────────────────────────────────
TOTAL_BACKUPS=$(ls "$BACKUP_DIR"/hospital_backup_*.sql.gz 2>/dev/null | wc -l)
ESPACIO=$(du -sh "$BACKUP_DIR" | cut -f1)
log "✓ Total backups almacenados: $TOTAL_BACKUPS — Espacio usado: $ESPACIO"
log "Backup completado exitosamente"
log "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

exit 0
