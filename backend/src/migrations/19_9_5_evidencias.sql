-- Evidencias fotográficas por área y asignación, independientes de Archivos generales.
CREATE TABLE IF NOT EXISTS limpieza_evidencia_reglas (
  area_id INT PRIMARY KEY,
  obligatoria BOOLEAN NOT NULL DEFAULT FALSE,
  actualizado_por INT NULL,
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (area_id) REFERENCES areas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS limpieza_evidencia_reglas_items (
  item_id INT PRIMARY KEY,
  obligatoria BOOLEAN NOT NULL DEFAULT FALSE,
  actualizado_por INT NULL,
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items_checklist(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Registrar cambios de requisitos con fecha de vigencia: no aplicar reglas nuevas retroactivamente.
CREATE TABLE IF NOT EXISTS limpieza_evidencia_reglas_historial (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('area','actividad') NOT NULL,
  referencia_id INT NOT NULL,
  obligatoria BOOLEAN NOT NULL,
  vigente_desde DATE NOT NULL,
  actualizado_por INT NOT NULL,
  registrado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_historia_regla (tipo,referencia_id,vigente_desde,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS limpieza_evidencias (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  asignacion_id INT NOT NULL,
  area_id INT NOT NULL,
  item_id INT NULL,
  personal_id INT NOT NULL,
  sede_id INT NOT NULL,
  fecha DATE NOT NULL,
  momento ENUM('antes','despues') NOT NULL,
  archivo VARCHAR(110) NOT NULL UNIQUE,
  mime VARCHAR(30) NOT NULL,
  tamano INT UNSIGNED NOT NULL,
  sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  nota VARCHAR(500) NULL,
  cargado_por_tipo ENUM('empleado','usuario') NOT NULL,
  cargado_por_id INT NOT NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ev_asig (asignacion_id,area_id,item_id,id),
  INDEX idx_ev_fecha (sede_id,fecha,personal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS limpieza_evidencia_revisiones (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  asignacion_id INT NOT NULL,
  area_id INT NOT NULL,
  item_id INT NULL,
  sede_id INT NOT NULL,
  personal_id INT NOT NULL,
  fecha DATE NOT NULL,
  estado ENUM('verificada','observada','no_aplica') NOT NULL,
  observacion VARCHAR(600) NULL,
  hasta_evidencia_id BIGINT NOT NULL DEFAULT 0,
  revisado_por INT NOT NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ev_rev (asignacion_id,area_id,item_id,id),
  INDEX idx_ev_rev_fecha (sede_id,fecha)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
