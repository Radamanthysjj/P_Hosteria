
-- Adjuntos transversales a solicitudes, recepciones e inventarios.
-- Un archivo físico se conserva una sola vez y se referencia por registro.
CREATE TABLE IF NOT EXISTS documentos_vinculados (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  archivo_id INT NOT NULL UNIQUE,
  entidad ENUM('solicitud','recepcion','inventario_item','inventario_movimiento') NOT NULL,
  entidad_id BIGINT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  eliminado_en DATETIME NULL,
  eliminado_por INT NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_documentos_registro(entidad, entidad_id, eliminado_en),
  FOREIGN KEY (archivo_id) REFERENCES archivos(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
