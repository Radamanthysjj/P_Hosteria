-- Para instalaciones existentes (la aplicación también crea esta tabla al iniciar el módulo).
CREATE TABLE IF NOT EXISTS permisos_rol (
 rol VARCHAR(40) NOT NULL,
 modulo VARCHAR(40) NOT NULL,
 puede_ver BOOLEAN NOT NULL DEFAULT TRUE,
 puede_editar BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY (rol,modulo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
