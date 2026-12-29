# HSL Hostería

**HSL Executive Analytics · actualización de la versión 1.16.0**

## Actualización— Cumplimiento de Limpieza

- Checklist, Mis tareas, Resumen, historial mensual, análisis histórico y reportes usan el mismo criterio: actividades realizadas / actividades asignadas, sin promediar porcentajes intermedios.
- Los estados del personal son mutuamente excluyentes. Los turnos todavía no iniciados y sin actividades se diferencian de pendientes; las actividades no realizadas permanecen en el denominador. El turno nocturno conserva su fecha real.
- Se mantienen iconos, temas, reportes locales y volúmenes de Docker. No requiere restablecer ni volver a marcar chequeos.
- Los datos anteriores se recalculan con las asignaciones y el catálogo disponibles. No es posible reconstruir con certeza las actividades históricas si fueron borradas o cambiaron de catálogo; no se fabrican datos.
- Consulta `documentacion/VALIDACION_1.16.8.md` para pruebas y límites.

## Actualización — Reportes desde cada módulo y Centro de Reportes

- Los accesos independientes de inventarios se restauran: la ruta `/inventario/reportes` ya no redirige a `/reporte`. El menú vuelve a mostrar ambos según sus permisos.
- Botón Reportes dentro de Checklists, Operaciones por servicio, Solicitudes de Cocina, Roles mensuales, Asistencia y Ausentismo. Abre una ventana de consulta de solo lectura sin abandonar el módulo ni desmontar el formulario operativo. Conserva los botones anteriores de exportación individual.
- Ambos accesos reutilizan las vistas y exportadores existentes. Los permisos del Centro y del módulo fuente siguen siendo necesarios; no se amplían permisos. Los reportes de inventarios conservan su acceso específico.
- Los iconos y estados nuevos reutilizan las variables de color de las tres paletas existentes, modo claro y oscuro; encabezados e iconos de acción primaria mantienen el contraste propio del botón. No se cambian las apariencias globales.
- Sin migraciones ni nuevas dependencias. Conserva el `.env`, `setup/` y los volúmenes. Comprueba la navegación y la exportación real en Docker.
- Validación: 113 pruebas Node aprobadas (1 omitida), 4 pruebas Python, 125 archivos analizados y 18 escenarios visuales aislados. No se ejecutó la aplicación completa.

## Actualización — Centro de Reportes unificado

- En Reportes se seleccionan los servicios y tipos de documentos sin ir a pantallas de registro. Se mantienen los permisos y los módulos operativos originales.
- Nuevas consultas de solo lectura para pedidos de Cocina, Lavandería, Sastrería, Asistencia, Ausentismo y Roles importados. PDF con logos originales, Excel y gráficas opcionales. Rango máximo de 366 días y 5,000 registros; roles por mes y versión.
- Se conservan los reportes diarios de Limpieza, los de inventario y el análisis histórico en vistas internas. Se reutilizan estilos y colores existentes. No hay migración ni cambios de Docker.
- Validación: 107 pruebas Node aprobadas, una omitida; cuatro pruebas de respaldos y 90 comprobaciones aisladas de CSS aprobadas. Pendiente ejecutar en Docker y verificar exportaciones con datos reales.

## Actualización — Estabilidad visual

- Caché y cancelación de consultas históricas, reportes e historial mensual; reserva de espacio durante la carga.
- Opción «Incluir gráficas» alineada con los controles de exportación en reportes de Limpieza y reutilizada en inventarios.
- Se mantienen el instalador de Windows, logos, Docker y base de datos. No se requieren nuevas tablas.
- 95 pruebas Node aprobadas (1 omitida), 4 Python aprobadas y 90 comprobaciones aisladas de CSS/HTML. Pendiente ejecución real en Docker y compilación Vite.

## Actualización — Iconografía

- Iconos explícitos en tarjetas de reportes de inventarios, reportes de Limpieza, Auditoría y resumen histórico. Icono de respaldo en el componente compartido.
- Iconos SVG Lucide locales, colores de alto contraste y tratamiento de alto contraste de Windows.
- Conserva la configuración, base de datos y el instalador de Windows de 1.16.3.
- Conserva `.env`, `setup/` y volúmenes de Docker.
- Validación: 86 pruebas Node aprobadas (1 omitida), 4 Python aprobadas; 18 escenarios visuales aislados. Consulta la documentación de mantenimiento. No se ejecutó Docker ni compilación Vite en este entorno.

## Actualización 1.16.3 — Iniciador Windows

- Detección efectiva de Python por PATH, registro, carpetas habituales y lanzador `py`.
- Diagnóstico independiente de Python, Docker, Compose y configuración existente.
- Protección ante ausencia de `.env` con volúmenes o contenedores anteriores.
- Consulta `LEEME_INSTALADOR_WINDOWS.txt`. No se modifican módulos, tablas ni volúmenes.
- Validación local: 81 pruebas Node aprobadas, una omitida; cuatro pruebas Python aprobadas. No se ejecutó el iniciador en Windows ni Docker.

## Actualización — Executive Analytics UI/UX

- Análisis histórico: seis secciones (Resumen, Comparaciones, Departamentos, Metas, Reportes e Importaciones). Dietas y comidas están dentro de Departamentos y Reportes.
- Importaciones: selecciona el tipo de registro, descarga su plantilla, arrastra o selecciona un XLSX, valida, revisa y confirma. El campo nativo queda oculto y se activa desde un botón accesible. Límite: 2,000 filas y 3 MB. Si cambias de archivo o tipo se invalida la revisión anterior.
- El historial muestra hasta 100 grupos de registros confirmados, con archivo, responsable, fecha, cantidad y huella SHA-256. Las cargas rechazadas se muestran durante la validación, pero no se guardan en ese historial.
- Los filtros de períodos se comparten entre las vistas. La configuración de metas y la exportación avanzada se mantienen. Los reportes conservan su generador institucional y logotipos originales.
- Se preservan los tres perfiles de color realmente presentes (classic, blue, violet) y modos claro/oscuro. No se añade una apariencia Glassy independiente en esta revisión.
- No hay migraciones nuevas ni cambios en Docker. Conserva `.env`, `setup/` y los volúmenes de tu instalación. Haz respaldo antes de actualizar.
- Validación: 82 pruebas registradas; 81 aprobadas, 1 omitida por falta de JSZip. Pruebas visuales aisladas del importador: 30/30 combinaciones sin desbordamiento del documento ni botones recortados, usando Chromium, marcado derivado del JSX y estilos base simulados. No se ejecutó el frontend React completo ni Docker/MySQL; verifica el flujo real en tu instalación.

## Actualizar una instalación existente (Mac o Windows)

1. Desde tu instalación funcional, realiza y verifica un respaldo integral. Conserva también una copia independiente de MySQL, archivos adjuntos, `.env` y `setup/`. Guarda la carpeta anterior.
2. Extrae este ZIP en una carpeta nueva. Copia de forma segura el `.env` y la configuración de `setup/` de la instalación que ya funciona. Si la ruta externa de respaldos es relativa, verifica que siga apuntando a la misma carpeta existente. No generes nuevas credenciales sobre tu instalación anterior.
3. Inicia Docker Desktop. En Mac, abre Terminal en la carpeta extraída y ejecuta `bash INICIAR_MAC.sh`. En Windows, ejecuta `INICIAR_WINDOWS.bat`.
4. Abre http://localhost:8081 después de que el iniciador confirme la disponibilidad. Comprueba «Versión: 1.16.8» y que estén tus datos anteriores.

El nombre del proyecto Compose, los volúmenes y la configuración de almacenamiento no cambiaron. El backend crea de forma idempotente las tablas `historico_indicadores`, `historico_departamentos` y `historico_metas`; no borra los registros operativos. **Nunca ejecutes `docker compose down -v` para actualizar.** Si necesitas regresar a la versión anterior, utiliza la carpeta y configuración anteriores; esa versión no muestra los datos nuevos de análisis histórico. No restaures copias antiguas indiscriminadamente sobre producción.

## Análisis histórico

- Ingresa como Administrador o Jefe de Hostería con los permisos correspondientes a cada indicador. Desde Resumen, Dashboard de inventarios, Operaciones por servicio y Reportes y documentos puedes acceder mediante **Comparar años** / **Reportes comparativos**. También está disponible en el menú Reportes y Documentos → Análisis histórico.
- Elige servicio, indicador, entre 2 y 4 años y los mismos meses. Hay accesos para año completo, trimestre y semestre. Los meses abiertos se rechazan. Los indicadores globales no heredan filtros de sede del dashboard: su alcance es institucional.
- Las vistas incluyen área, líneas, barras comparativas, mapa de calor y cobertura de registros. Los datos faltantes no se convierten en cero; el total y la variación solo aparecen cuando todos los meses del período tienen registros. Esto no certifica que cada registro de origen sea completo.
- El PDF comparativo reutiliza el logo original del Hospital San Lorenzo, el encabezado institucional, el título bajo la línea dorada, las firmas dinámicas y el visor con impresión y descarga. Excel incluye los resultados, gráficas nativas editables vinculadas a celdas y trazabilidad.

## Carga de registros históricos

Solo Administrador. En Análisis histórico → Importar histórico, descarga **Plantilla Excel**. Llena la hoja `Indicadores`, conservando los encabezados. La hoja `Catálogo` contiene los códigos y unidades. Introduce el mes como texto `AAAA-MM`, el valor numérico mensual y la fuente. Para cumplimiento, `valor` es el número de chequeos completados y `denominador` el total de actividades asignadas; no se introduce un porcentaje directamente. Para los demás, deja el denominador vacío. No uses fórmulas ni agregues filas de subtotales. La carga acepta hasta 2.000 registros y 3 MB por archivo.

Usa **Validar archivo**, corrige las filas con errores y después confirma la importación. El servidor vuelve a validar el archivo. Solo acepta meses cerrados, y no sobrescribe un indicador/mes existente ni lo suma a registros operativos. Se registra el archivo, la fila, la fuente, su SHA-256 y el usuario. Si aparecen operaciones posteriormente, se da prioridad a estas y se indica el solapamiento. Los datos históricos son agregados analíticos, no entradas, salidas, asistencias ni solicitudes ficticias.

La base 1.15.8 no tiene tablas de raciones o dietas. Los indicadores de raciones de Cocina disponibles en esta versión dependen de importaciones verificadas. Los pedidos de Cocina y el resto de indicadores con fuente operativa se obtienen de sus tablas reales. Los inventarios comparan número de movimientos, nunca una suma de unidades heterogéneas. El cumplimiento histórico operativo mide actividades asignadas evaluables, incluidas pendientes y no realizadas; las importaciones anteriores conservan su fuente y valores originales.

## Reportes y firmas

Selecciona **Vista previa PDF**. El visor permite descargar el mismo PDF e imprimir; si el navegador no admite impresión desde el visor, usa **Abrir PDF** y el diálogo de impresión. Para Excel selecciona **Excel**.

Las firmas manuales reutilizan la configuración general mensual de Centro de reportes de inventarios → Firmas (almacén general). Para insertar tu imagen de firma personal, configura un firmante activo con tu nombre completo, registra tu propia firma y autoriza cada exportación desde Análisis histórico con tu contraseña. Se audita la versión de firma y la huella del documento; la imagen no equivale a una firma digital certificada.

## Análisis avanzado (nuevo)

En **Reportes y Documentos → Análisis histórico**, selecciona primero años y meses cerrados. Debajo de la evolución general encontrarás **Análisis avanzado**:

- **Departamentos:** compara entre dos y cuatro años, por indicador y departamento. La gráfica horizontal muestra hasta los diez primeros según subtotal observado del año de referencia; la tabla incluye todos los departamentos consultados, cobertura y subtotales. Un mes sin datos no equivale a cero. Lavandería y Sastrería utilizan sus registros por departamento; Inventarios utiliza el número de salidas por destino, sin sumar unidades incompatibles. No se atribuyen departamentos inexistentes a las entradas ni se equiparan áreas de limpieza con departamentos.
- **Dietas y comidas:** barras apiladas de las ocho dietas (corriente, diabética, blanda, hiposódica, líquida, astringente, hipograsa e hipoproteica) o de desayuno/almuerzo/cena, en el año de referencia. Puedes seleccionar el alcance institucional o un departamento. Las categorías faltantes se muestran como tales; la tabla identifica meses parciales. Los códigos de las dietas se agregaron al catálogo de importación.
- **Metas:** gráfica de resultados y objetivos, indicadores con marcador de meta, evaluación mensual y anual. Administración puede guardar y retirar metas por indicador, departamento y período (AAAA o AAAA-MM), indicando mínimo requerido o máximo permitido. El resultado anual solo se compara con la meta anual en un año completo con información de todos los meses; no se prorratea. Las modificaciones se auditan. Las metas pueden configurarse antes de que cierre el período.

**Datos por departamento:** descarga la plantilla en Análisis avanzado → Importar histórico por departamento. En la hoja `Departamentos` conserva `indicador`, `departamento`, `mes`, `valor` y `fuente`; mes en texto AAAA-MM, valor mensual numérico y fuente documental. Usa un registro por indicador, departamento y mes. Valida y confirma. Administración tiene acceso a la importación. Los datos por departamento se mantienen separados de los totales institucionales, por lo que una importación departamental no modifica el total histórico global. Si necesitas ambas vistas de Cocina, importa también los totales institucionales en la plantilla `Indicadores`. No se mezclan registros importados y operativos del mismo indicador/mes para la dimensión departamental. Usa los mismos nombres de departamento; se normalizan espacios, mayúsculas y acentos para detectar duplicados.

**Exportar:** desde la vista avanzada seleccionada, usa Excel editable o Vista previa PDF. Las gráficas editables (líneas, barras agrupadas, horizontales o apiladas) se vinculan a las celdas de sus propias tablas. Las celdas numéricas vacías representan datos ausentes. El generador compartido también las usa en Inventarios y en el reporte de cumplimiento de Limpieza. Otros exportadores heredados no se modificaron. Las firmas configuradas y la autorización personal de la próxima exportación se conservan. El PDF e impresión reutilizan los logos originales del Hospital y de SESAL.

## Validación de esta entrega

- 79 pruebas de código superadas (64 anteriores + 15 nuevas), incluyendo datos faltantes, normalización y duplicados, metas, permisos de alcance, desglose y composición de gráficos nativos XLSX.
- Se verificó en un archivo XLSX de prueba con el logo original la existencia de cuatro objetos de gráfico (línea, barra horizontal, barra agrupada y barra apilada) y sus referencias a celdas; el lector openpyxl reconoció los objetos y mantuvo los ceros y faltantes.
- No se dispone de Docker/MySQL ni de las dependencias completas React, PDFKit y ExcelJS. No se ha ejecutado la aplicación integrada, la generación de reportes con ExcelJS/PDFKit, ni la impresión física o la apertura en Microsoft Excel. La prueba XLSX verificó el componente OOXML con un libro aislado. Se recomienda validar en tu instalación antes de utilizar los nuevos reportes en producción.
- La base no registra las raciones operativas de Cocina: las dietas dependen de información real importada. Los nuevos gráficos se incorporan a Análisis histórico y al generador compartido, sin reemplazar los diseños de los módulos anteriores.

## Diagnóstico si no inicia

Desde la carpeta del sistema, `docker compose ps` y `docker compose logs --tail=80 backend frontend mysql`. Oculta datos sensibles antes de compartir los registros. No elimines los volúmenes ni cambies la configuración por prueba y error. Si hay un problema, conserva el respaldo y la versión anterior.
# P_Hosteria
