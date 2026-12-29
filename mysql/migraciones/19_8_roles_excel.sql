-- 19.8: tablas nuevas, sin sobrescribir datos de personal, asistencia o ausentismo.
CREATE TABLE IF NOT EXISTS roles_excel_periodos (
  servicio ENUM('cocina','lavanderia','limpieza') NOT NULL,
  periodo CHAR(7) NOT NULL,
  ultima_version INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY(servicio,periodo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS roles_excel_aliases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  servicio ENUM('cocina','lavanderia','limpieza') NOT NULL,
  nombre_normalizado VARCHAR(180) NOT NULL,
  personal_id INT NOT NULL,
  confirmado_por INT NOT NULL,
  confirmado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_alias_servicio(servicio,nombre_normalizado),
  FOREIGN KEY(personal_id) REFERENCES personal(id) ON DELETE RESTRICT,
  FOREIGN KEY(confirmado_por) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS roles_excel_versiones (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  servicio ENUM('cocina','lavanderia','limpieza') NOT NULL,
  periodo CHAR(7) NOT NULL,
  version INT UNSIGNED NOT NULL,
  archivo_nombre VARCHAR(200) NOT NULL,
  archivo_ruta VARCHAR(120) NOT NULL,
  archivo_sha256 CHAR(64) CHARACTER SET ascii NOT NULL,
  registrado_por INT NOT NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_rol_version(servicio,periodo,version),
  INDEX idx_rol_periodo(servicio,periodo),
  FOREIGN KEY(registrado_por) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS roles_excel_dias (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  version_id BIGINT UNSIGNED NOT NULL,
  personal_id INT NOT NULL,
  nombre_en_excel VARCHAR(150) NOT NULL,
  fecha DATE NOT NULL,
  codigo ENUM('A','B','C','L','F','V','IN') NOT NULL,
  UNIQUE KEY uk_version_persona_fecha(version_id,personal_id,fecha),
  INDEX idx_personal_fecha(personal_id,fecha),
  FOREIGN KEY(version_id) REFERENCES roles_excel_versiones(id) ON DELETE RESTRICT,
  FOREIGN KEY(personal_id) REFERENCES personal(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
