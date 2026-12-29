SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS sedes (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  nombre    VARCHAR(150) NOT NULL,
  direccion VARCHAR(300),
  activo    BOOLEAN DEFAULT TRUE,
  creado    DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  sede_id       INT,
  nombre        VARCHAR(150) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  rol           ENUM('admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria') NOT NULL DEFAULT 'supervisor',
  activo        BOOLEAN DEFAULT TRUE,
  ultimo_login  DATETIME NULL,
  creado        DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sede_id) REFERENCES sedes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS areas (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  orden  INT DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS items_checklist (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  area_id     INT NOT NULL,
  descripcion VARCHAR(300) NOT NULL,
  orden       INT DEFAULT 0,
  activo      BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (area_id) REFERENCES areas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS departamentos (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(100) NOT NULL,
  descripcion VARCHAR(200),
  activo      BOOLEAN DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS personal (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  sede_id         INT NOT NULL,
  departamento_id INT NULL,
  nombre          VARCHAR(150) NOT NULL,
  zona            VARCHAR(200) NOT NULL DEFAULT '-',
  turno           VARCHAR(10)  NULL,
  pin_hash        VARCHAR(255) NULL,
  fecha_ingreso   DATE NULL,
  servicio        VARCHAR(20) NOT NULL DEFAULT 'limpieza',
  identidad       CHAR(13) NULL,
  correo          VARCHAR(254) NULL,
  celular         VARCHAR(8) NULL,
  rtn             CHAR(14) NULL,
  activo          BOOLEAN DEFAULT TRUE,
  creado          DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sede_id)         REFERENCES sedes(id)       ON DELETE CASCADE,
  FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feriados (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  fecha       DATE NOT NULL,
  descripcion VARCHAR(150) NOT NULL,
  activo      BOOLEAN DEFAULT TRUE,
  creado      DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unico_feriado (fecha)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS asignaciones (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  personal_id INT NOT NULL,
  zona        VARCHAR(200) NOT NULL,
  activo      BOOLEAN DEFAULT TRUE,
  creado      DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chequeos (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  personal_id     INT NOT NULL,
  sede_id         INT NOT NULL,
  item_id         INT NOT NULL,
  area_id         INT NOT NULL,
  supervisor_id   INT NOT NULL,
  asignacion_id   INT NULL,
  turno_diario_id INT NULL,
  asig_diaria_id  INT NULL,
  fecha           DATE NOT NULL,
  completado      TINYINT(1) DEFAULT 0,
  no_realizado    TINYINT(1) DEFAULT 0,
  hora_completado DATETIME,
  UNIQUE KEY unico (personal_id, item_id, fecha, asignacion_id),
  UNIQUE KEY unico_chequeo_diario (personal_id, item_id, fecha, asig_diaria_id),
  FOREIGN KEY (personal_id)   REFERENCES personal(id)        ON DELETE CASCADE,
  FOREIGN KEY (sede_id)       REFERENCES sedes(id)           ON DELETE CASCADE,
  FOREIGN KEY (item_id)       REFERENCES items_checklist(id) ON DELETE CASCADE,
  FOREIGN KEY (area_id)       REFERENCES areas(id)           ON DELETE CASCADE,
  FOREIGN KEY (supervisor_id) REFERENCES usuarios(id)        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS observaciones (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  personal_id   INT NOT NULL,
  sede_id       INT NOT NULL,
  supervisor_id INT NOT NULL,
  asignacion_id INT,
  fecha         DATE NOT NULL,
  texto         TEXT NOT NULL,
  creado        DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (personal_id)   REFERENCES personal(id) ON DELETE CASCADE,
  FOREIGN KEY (sede_id)       REFERENCES sedes(id)    ON DELETE CASCADE,
  FOREIGN KEY (supervisor_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventario_almacenes (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  activo BOOLEAN DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventario_categorias (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  almacen_id INT NOT NULL DEFAULT 1,
  nombre     VARCHAR(100) NOT NULL,
  tipo       ENUM('producto','equipo') NOT NULL DEFAULT 'producto',
  activo     BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (almacen_id) REFERENCES inventario_almacenes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventario_items (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  almacen_id   INT NOT NULL DEFAULT 1,
  categoria_id INT NOT NULL,
  nombre       VARCHAR(150) NOT NULL,
  descripcion  VARCHAR(300),
  unidad       VARCHAR(50) NOT NULL DEFAULT 'unidad',
  stock_actual DECIMAL(10,2) DEFAULT 0,
  stock_minimo DECIMAL(10,2) DEFAULT 5,
  precio_actual DECIMAL(14,4) NOT NULL DEFAULT 0,
  clasificacion_cocina ENUM('perecederos','abarroteria') NULL DEFAULT NULL,
  activo       BOOLEAN DEFAULT TRUE,
  creado       DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (almacen_id)   REFERENCES inventario_almacenes(id)  ON DELETE CASCADE,
  FOREIGN KEY (categoria_id) REFERENCES inventario_categorias(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventario_movimientos (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  item_id         INT NOT NULL,
  usuario_id      INT NOT NULL,
  tipo            ENUM('entrada','salida') NOT NULL,
  cantidad        DECIMAL(10,2) NOT NULL,
  motivo          VARCHAR(300),
  fecha_tramite   DATE,
  num_requisicion VARCHAR(50),
  proveedor       VARCHAR(150),
  num_factura     VARCHAR(80),
  referencia_recepcion VARCHAR(80) NULL,
  fecha_factura DATE NULL,
  cocina_recepcion_id BIGINT NULL,
  departamento_destino VARCHAR(140) NULL,
  fecha           DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id)    REFERENCES inventario_items(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS archivos (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id    INT NOT NULL,
  sede_id       INT,
  personal_id   INT,
  asignacion_id INT,
  tipo          ENUM('foto','documento') NOT NULL,
  nombre        VARCHAR(255) NOT NULL,
  nombre_orig   VARCHAR(255) NOT NULL,
  mimetype      VARCHAR(100),
  tamano        INT,
  descripcion   VARCHAR(300),
  servicio      VARCHAR(20) NULL,
  categoria_documental VARCHAR(50) NULL,
  eliminado_en  DATETIME NULL,
  eliminado_por INT NULL,
  fecha         DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id) ON DELETE CASCADE,
  FOREIGN KEY (sede_id)     REFERENCES sedes(id)    ON DELETE SET NULL,
  FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auditoria (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id     INT,
  usuario_nombre VARCHAR(150),
  accion         VARCHAR(100) NOT NULL,
  modulo         VARCHAR(50)  NOT NULL,
  detalle        TEXT,
  ip             VARCHAR(45),
  fecha          DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS turnos_diarios (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  personal_id INT NOT NULL,
  fecha       DATE NOT NULL,
  turno       VARCHAR(10) NOT NULL,
  sede_id     INT NOT NULL,
  creado_por  INT,
  creado      DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unico_turno_dia (personal_id, fecha),
  FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE CASCADE,
  FOREIGN KEY (sede_id)     REFERENCES sedes(id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS asignaciones_diarias (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  turno_diario_id  INT NOT NULL,
  personal_id      INT NOT NULL,
  fecha            DATE NOT NULL,
  zona             VARCHAR(200) NOT NULL,
  area_ids_json    TEXT NULL,
  activo           BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (turno_diario_id) REFERENCES turnos_diarios(id) ON DELETE CASCADE,
  FOREIGN KEY (personal_id)     REFERENCES personal(id)       ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_intentos (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(150) NOT NULL,
  ip    VARCHAR(45),
  fecha DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recovery_tokens (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  token      VARCHAR(64) NOT NULL UNIQUE,
  expira     DATETIME NOT NULL,
  usado      BOOLEAN DEFAULT FALSE,
  creado     DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS asistencia (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  personal_id    INT NOT NULL,
  turno_id       INT NOT NULL,
  fecha          DATE NOT NULL,
  turno          VARCHAR(10) NOT NULL,
  estado         ENUM('presente','tardanza','ausente') NOT NULL DEFAULT 'presente',
  nota           VARCHAR(300) NULL,
  registrado_por INT NOT NULL,
  creado         DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unico_asistencia (personal_id, fecha, turno),
  FOREIGN KEY (personal_id)    REFERENCES personal(id)       ON DELETE CASCADE,
  FOREIGN KEY (turno_id)       REFERENCES turnos_diarios(id)  ON DELETE CASCADE,
  FOREIGN KEY (registrado_por) REFERENCES usuarios(id)        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── DATOS INICIALES ───────────────────────────────────────────
INSERT IGNORE INTO sedes (id, nombre, direccion) VALUES
  (1,'Hospital Central','Tegucigalpa, Honduras');

INSERT IGNORE INTO areas (id, nombre, orden) VALUES
  (1,'Pasillos',1),(2,'Baños',2),(3,'Oficinas',3),(4,'Basureros',4);

INSERT IGNORE INTO items_checklist (area_id, descripcion, orden) VALUES
  (1,'Piso barrido y trapeado',1),
  (1,'Sin obstáculos en el corredor',2),
  (1,'Paredes y zócalos limpios',3),
  (1,'Sin malos olores',4),
  (1,'Señalización de piso mojado si aplica',5),
  (2,'Inodoros y sanitarios limpios y desinfectados',1),
  (2,'Lavamanos y grifos sin sarro',2),
  (2,'Pisos desinfectados',3),
  (2,'Papel higiénico repuesto',4),
  (2,'Jabón líquido repuesto',5),
  (2,'Papelera vaciada y con bolsa nueva',6),
  (2,'Espejos limpios sin manchas',7),
  (3,'Pisos limpios',1),
  (3,'Escritorios y superficies sin polvo',2),
  (3,'Papeleras vaciadas y con bolsa nueva',3),
  (3,'Ventanas y vidrios sin manchas',4),
  (3,'Sillas limpias',5),
  (4,'Bolsa de basura reemplazada',1),
  (4,'Contenedor limpio por dentro',2),
  (4,'Basura llevada al área de residuos',3),
  (4,'Separación correcta: común y bioinfeccioso',4),
  (4,'Área alrededor del basurero limpia',5);

-- No hay administrador predeterminado. Lo crea el asistente inicial al arrancar.

INSERT IGNORE INTO inventario_almacenes (id, nombre) VALUES
  (1,'Limpieza'),(2,'Cocina'),(3,'Sastrería'),(4,'Lavandería');

INSERT IGNORE INTO inventario_categorias (id, almacen_id, nombre, tipo) VALUES
  (1,1,'Desinfectantes','producto'),
  (2,1,'Artículos de limpieza','producto'),
  (3,1,'Papelería e higiene','producto'),
  (4,1,'Equipos de limpieza','equipo'),
  (5,1,'Equipos de protección','equipo');

INSERT IGNORE INTO inventario_categorias (almacen_id, nombre, tipo) VALUES
  (2,'Alimentos y víveres','producto'),
  (2,'Utensilios de cocina','equipo'),
  (2,'Desechables de cocina','producto'),
  (3,'Telas e insumos','producto'),
  (3,'Herramientas de sastrería','equipo'),
  (4,'Detergentes y químicos','producto'),
  (4,'Ropa hospitalaria','producto'),
  (4,'Equipos de lavandería','equipo');

-- ── PROGRAMACIÓN LABORAL ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS turnos_laborales (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  departamento_id INT NOT NULL,
  codigo         VARCHAR(10) NOT NULL,
  nombre         VARCHAR(100) NOT NULL,
  hora_inicio    TIME NOT NULL,
  hora_fin       TIME NOT NULL,
  activo         BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS programacion_laboral (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  personal_id     INT NOT NULL,
  departamento_id INT NOT NULL,
  turno_laboral_id INT NOT NULL,
  fecha_inicio    DATE NOT NULL,
  fecha_fin       DATE,
  dias_semana     VARCHAR(20) DEFAULT '1,2,3,4,5,6,7',
  activo          BOOLEAN DEFAULT TRUE,
  creado          DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (personal_id)      REFERENCES personal(id)         ON DELETE CASCADE,
  FOREIGN KEY (departamento_id)  REFERENCES departamentos(id)    ON DELETE CASCADE,
  FOREIGN KEY (turno_laboral_id) REFERENCES turnos_laborales(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── SALDO DE VACACIONES ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS saldo_vacaciones (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  personal_id   INT NOT NULL,
  anio          INT NOT NULL,
  dias_asignados DECIMAL(5,1) DEFAULT 0,
  dias_ajuste   DECIMAL(5,1) DEFAULT 0,
  dias_usados   DECIMAL(5,1) DEFAULT 0,
  nota_ajuste   VARCHAR(300),
  creado        DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unico_saldo (personal_id, anio),
  FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ajustes_saldo_vacaciones (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  personal_id    INT NOT NULL,
  anio           INT NOT NULL,
  dias           DECIMAL(5,1) NOT NULL,
  nota           VARCHAR(300) NOT NULL,
  usuario_id     INT NULL,
  usuario_nombre VARCHAR(150),
  creado         DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permisos_usuario (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id   INT NOT NULL,
  modulo       VARCHAR(40) NOT NULL,
  puede_ver    BOOLEAN DEFAULT TRUE,
  puede_editar BOOLEAN DEFAULT TRUE,
  UNIQUE KEY unico_permiso (usuario_id, modulo),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Políticas de acceso por rol; cada usuario puede conservar excepciones explícitas.
CREATE TABLE IF NOT EXISTS permisos_rol (
  rol VARCHAR(40) NOT NULL,
  modulo VARCHAR(40) NOT NULL,
  puede_ver BOOLEAN NOT NULL DEFAULT TRUE,
  puede_editar BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (rol,modulo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── AUSENTISMO ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ausentismo (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  personal_id     INT NOT NULL,
  tipo            ENUM('incapacidad','inasistencia','abandono','vacaciones','permiso_horas','permiso_dia') NOT NULL,
  fecha_inicio    DATE NOT NULL,
  fecha_fin       DATE NOT NULL,
  hora_inicio     TIME NULL,
  hora_fin        TIME NULL,
  dias_habiles    DECIMAL(5,1) DEFAULT 0,
  estado          ENUM('pendiente','aprobado','rechazado','anulado') NOT NULL DEFAULT 'pendiente',
  justificacion   ENUM('justificada','injustificada','pendiente') NOT NULL DEFAULT 'pendiente',
  motivo          TEXT,
  nota_admin      VARCHAR(300),
  cubierto_por    INT NULL,
  impacto         TEXT NULL,
  reincidencia    BOOLEAN DEFAULT FALSE,
  num_reincidencia INT DEFAULT 0,
  registrado_por  INT NOT NULL,
  aprobado_por    INT NULL,
  fecha_aprobacion DATETIME NULL,
  creado          DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (personal_id)    REFERENCES personal(id)  ON DELETE CASCADE,
  FOREIGN KEY (cubierto_por)   REFERENCES personal(id)  ON DELETE SET NULL,
  FOREIGN KEY (registrado_por) REFERENCES usuarios(id)  ON DELETE CASCADE,
  FOREIGN KEY (aprobado_por)   REFERENCES usuarios(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ausentismo_evidencias (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  ausentismo_id INT NOT NULL,
  nombre        VARCHAR(255) NOT NULL,
  nombre_orig   VARCHAR(255) NOT NULL,
  mimetype      VARCHAR(100),
  tamano        INT,
  creado        DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ausentismo_id) REFERENCES ausentismo(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── CAMBIOS DE TURNO ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cambios_turno (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  empleado_a      INT NOT NULL,
  empleado_b      INT NOT NULL,
  departamento_id INT NOT NULL,
  fecha           DATE NOT NULL,
  turno_a_original VARCHAR(10) NOT NULL,
  turno_b_original VARCHAR(10) NOT NULL,
  turno_a_efectivo VARCHAR(10) NOT NULL,
  turno_b_efectivo VARCHAR(10) NOT NULL,
  motivo          TEXT NOT NULL,
  estado          ENUM('pendiente','aprobado','rechazado') DEFAULT 'pendiente',
  aprobado_por    INT NULL,
  fecha_aprobacion DATETIME NULL,
  nota_admin      VARCHAR(300),
  registrado_por  INT NOT NULL,
  creado          DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (empleado_a)       REFERENCES personal(id)     ON DELETE CASCADE,
  FOREIGN KEY (empleado_b)       REFERENCES personal(id)     ON DELETE CASCADE,
  FOREIGN KEY (departamento_id)  REFERENCES departamentos(id) ON DELETE CASCADE,
  FOREIGN KEY (aprobado_por)     REFERENCES usuarios(id)     ON DELETE SET NULL,
  FOREIGN KEY (registrado_por)   REFERENCES usuarios(id)     ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cambios_turno_evidencias (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  cambio_id      INT NOT NULL,
  nombre         VARCHAR(255) NOT NULL,
  nombre_orig    VARCHAR(255) NOT NULL,
  mimetype       VARCHAR(100),
  tamano         INT,
  creado         DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cambio_id) REFERENCES cambios_turno(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── DATOS INICIALES DEPARTAMENTOS ─────────────────────────────
INSERT IGNORE INTO departamentos (id, nombre) VALUES
  (1,'Limpieza'),(2,'Cocina'),(3,'Lavandería'),(4,'Sastrería');

INSERT IGNORE INTO turnos_laborales (departamento_id, codigo, nombre, hora_inicio, hora_fin) VALUES
  (1,'A','Turno A','06:00:00','14:00:00'),
  (1,'B','Turno B','14:00:00','20:00:00'),
  (1,'C','Turno C','20:00:00','06:00:00'),
  (2,'A','Turno A','06:00:00','14:00:00'),
  (2,'B','Turno B','10:00:00','18:00:00'),
  (3,'A','Turno A','06:00:00','14:00:00'),
  (3,'B','Turno B','10:00:00','18:00:00'),
  (4,'U','Turno Único','08:00:00','16:00:00');


-- Solicitudes de Cocina; esquema único de instalación (18.4)
CREATE TABLE IF NOT EXISTS cocina_precios (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, item_id INT NOT NULL, anterior DECIMAL(14,4) NOT NULL,
    nuevo DECIMAL(14,4) NOT NULL, motivo VARCHAR(300) NOT NULL, usuario_id INT NOT NULL,
    fecha DATETIME DEFAULT CURRENT_TIMESTAMP, INDEX(item_id),
    FOREIGN KEY(item_id) REFERENCES inventario_items(id), FOREIGN KEY(usuario_id) REFERENCES usuarios(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS firmas_config (
    id INT AUTO_INCREMENT PRIMARY KEY, nombre VARCHAR(160) NOT NULL, identidad VARCHAR(30),
    cargo VARCHAR(120) NOT NULL, documento VARCHAR(80) NOT NULL DEFAULT 'solicitud',
    posicion ENUM('izquierda','derecha') NOT NULL, tratamiento VARCHAR(30) NULL, activo BOOLEAN NOT NULL DEFAULT TRUE,
    actualizado DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY un_documento_posicion(documento,posicion)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cocina_solicitudes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, numero VARCHAR(40) UNIQUE,
    usuario_id INT NOT NULL, aprobador_id INT NULL, creado DATETIME DEFAULT CURRENT_TIMESTAMP,
    autorizado DATETIME NULL, fecha_firma DATE NULL, firma_registrada_por INT NULL,
    justificacion TEXT NOT NULL, objeto_gasto VARCHAR(20) NOT NULL DEFAULT '31110',
    estado ENUM('borrador','pendiente','autorizada','firma_pendiente','parcial','completada','rechazada','cancelada') NOT NULL DEFAULT 'borrador',
    observacion TEXT NULL, firma_izq_nombre VARCHAR(160), firma_izq_identidad VARCHAR(30), firma_izq_cargo VARCHAR(120),
    firma_der_nombre VARCHAR(160), firma_der_identidad VARCHAR(30), firma_der_cargo VARCHAR(120),
    INDEX(estado), FOREIGN KEY(usuario_id) REFERENCES usuarios(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Numeración propia por ejercicio; cada año inicia en 0001, sin reutilizar anulados.
-- Registro operativo separado del inventario de materiales.
-- Ropa y trabajos no alteran stock automáticamente: sólo movimientos de inventario lo hacen.
CREATE TABLE IF NOT EXISTS hosteria_operaciones (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  servicio ENUM('lavanderia','sastreria') NOT NULL,
  tipo VARCHAR(40) NOT NULL,
  fecha DATE NOT NULL,
  departamento VARCHAR(140) NOT NULL,
  descripcion VARCHAR(200) NOT NULL,
  cantidad DECIMAL(12,2) NOT NULL,
  unidad VARCHAR(30) NOT NULL,
  referencia VARCHAR(80) NULL,
  observaciones VARCHAR(500) NULL,
  usuario_id INT NOT NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_operacion_servicio_fecha(servicio,fecha),
  FOREIGN KEY(usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cocina_solicitud_consecutivos (
  anio SMALLINT UNSIGNED PRIMARY KEY,
  ultimo INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Conserva la historia de revisiones y cambios de estado sin alterar recepciones.
CREATE TABLE IF NOT EXISTS cocina_solicitud_revisiones (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  solicitud_id BIGINT NOT NULL,
  usuario_id INT NOT NULL,
  accion VARCHAR(45) NOT NULL,
  motivo VARCHAR(500),
  antes_json JSON NULL,
  despues_json JSON NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_solicitud_revisiones (solicitud_id,id),
  FOREIGN KEY (solicitud_id) REFERENCES cocina_solicitudes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cocina_solicitud_detalles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, solicitud_id BIGINT NOT NULL, item_id INT NOT NULL,
    descripcion VARCHAR(150) NOT NULL, unidad VARCHAR(50) NOT NULL,
    cantidad DECIMAL(12,2) NOT NULL, recibida DECIMAL(12,2) NOT NULL DEFAULT 0,
    precio_estimado DECIMAL(14,4) NOT NULL, INDEX(solicitud_id),
    FOREIGN KEY(solicitud_id) REFERENCES cocina_solicitudes(id), FOREIGN KEY(item_id) REFERENCES inventario_items(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cocina_recepciones (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, solicitud_id BIGINT NOT NULL, proveedor VARCHAR(160) NOT NULL,
    factura VARCHAR(80) NULL, fecha DATE NOT NULL, fecha_factura DATE NULL, referencia_recepcion VARCHAR(80) NULL, usuario_id INT NOT NULL,
    creado DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(solicitud_id) REFERENCES cocina_solicitudes(id),
    FOREIGN KEY(usuario_id) REFERENCES usuarios(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cocina_recepcion_detalles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, recepcion_id BIGINT NOT NULL, detalle_id BIGINT NOT NULL,
    cantidad DECIMAL(12,2) NOT NULL, precio_unitario DECIMAL(14,4) NOT NULL,
    FOREIGN KEY(recepcion_id) REFERENCES cocina_recepciones(id), FOREIGN KEY(detalle_id) REFERENCES cocina_solicitud_detalles(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cocina_capas_costo (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, item_id INT NOT NULL, recepcion_detalle_id BIGINT NULL,
    cantidad_inicial DECIMAL(12,2) NOT NULL, cantidad_restante DECIMAL(12,2) NOT NULL,
    precio_unitario DECIMAL(14,4) NOT NULL, fecha DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(item_id) REFERENCES inventario_items(id),
    FOREIGN KEY(recepcion_detalle_id) REFERENCES cocina_recepcion_detalles(id), INDEX(item_id,cantidad_restante)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cocina_salidas_costo (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, movimiento_id INT NOT NULL, capa_id BIGINT NOT NULL,
    cantidad DECIMAL(12,2) NOT NULL, costo_unitario DECIMAL(14,4) NOT NULL,
    FOREIGN KEY(movimiento_id) REFERENCES inventario_movimientos(id), FOREIGN KEY(capa_id) REFERENCES cocina_capas_costo(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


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

-- Sesiones con expiración por inactividad y revocación de servidor.
CREATE TABLE IF NOT EXISTS auth_sesiones (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  tipo ENUM('usuario','empleado') NOT NULL,
  principal_id INT NOT NULL,
  ultima_actividad DATETIME NOT NULL,
  vence DATETIME NOT NULL,
  INDEX idx_vencimiento (vence),
  INDEX idx_principal (tipo,principal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Roles Excel 19.8: creación solo de tablas nuevas.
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


-- Firmas privadas: las imágenes no se exponen como rutas públicas ni forman parte
-- de la respuesta de configuración. Se copian al documento solo con autorización.
CREATE TABLE IF NOT EXISTS firmas_imagenes (
  documento VARCHAR(80) NOT NULL, posicion VARCHAR(15) NOT NULL,
  png MEDIUMBLOB NOT NULL, actualizado DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(documento,posicion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS cocina_solicitud_firmas (
  solicitud_id BIGINT NOT NULL, posicion VARCHAR(15) NOT NULL,
  png MEDIUMBLOB NOT NULL, registrado DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(solicitud_id,posicion),
  FOREIGN KEY(solicitud_id) REFERENCES cocina_solicitudes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
