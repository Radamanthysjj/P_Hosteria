# HSL Hostería 1— Validación de cumplimiento de Limpieza

## Causa y solución

La versión anterior dividía cada asignación entre todos los ítems del catálogo, aunque la programación limitara las áreas mediante `area_ids_json`. También contaba a un trabajador como completado si solo una asignación llegaba al 100%, agrupaba únicamente las etiquetas textuales de turno y calculaba el histórico con un denominador de marcaciones existentes.

La nueva lectura de programación y chequeos es compartida por el resumen diario, reportes y ambos históricos. El motor puro tiene copias idénticas (verificadas en tests) dentro de los contextos Docker de backend y frontend, de manera que Checklist y Mis tareas calculan los mismos numeradores y denominadores.

- Denominador: todos los ítems activos que corresponden a las asignaciones evaluables de cada turno. Las áreas no asignadas se excluyen. Las marcas pendientes o no realizadas siguen siendo parte del denominador. No se promedian porcentajes ya redondeados.
- Una asignación o turno queda completo únicamente si completó todas las actividades que le corresponden. Un registro marcado No realizado nunca cuenta como completado.
- Los estados son excluyentes: completo, en proceso, pendiente, no realizado (todas las actividades no realizadas), no iniciado y sin actividades. Si todo lo registrado es una mezcla de realizadas/no realizadas, se mantiene en proceso a efectos de cumplimiento (no alcanzó el 100%).
- Turnos futuros con ninguna marcación se muestran separados del cumplimiento; cuando empieza el horario configurado, sus actividades pendientes pasan al denominador. Turnos sin programación o sin actividades no se convierten en 0%. Si existe un turno iniciado sin chequeos, su cumplimiento sí es 0%.
- Se normalizan A/B/C y sus nombres. El arrastre nocturno usa el horario de Honduras y su margen de cierre; el histórico no duplica el turno en el día siguiente.
- Se reconcilian IDs diarios y legados: prioridad al ID diario y luego a la marcación más reciente. No se suman marcas ajenas o repetidas. Se valida el alcance de las correcciones de actividades; se protege contra reemplazar/eliminar turnos con marcaciones registradas, sin borrar nada.
- El gráfico circular usa segmentos SVG de longitud normalizada y puede representar un anillo completo al 100%; los estados no se duplican. Reportes mantienen su centro y accesos independientes, logos, firmas y gráficas nativas de Excel, así como los colores existentes.
- Resumen, historial y reporte de Limpieza reciben avisos de actualización sin desmontar los componentes principales.

## Pruebas efectuadas

- 124/124 pruebas Node exitosas (incluidas 10 nuevas), sin fallos ni omisiones. Las pruebas nuevas usan un repositorio de datos simulado y el servicio real de cálculo: mañana/tarde al 100%, inicio posterior de noche, ponderación de múltiples asignaciones, no realizada, cero marcaciones, áreas vacías, duplicados, referencias legadas, autorizaciones de sede, fechas de noche y paridad del motor cliente/servidor; validan contenido de los reportes y el origen del histórico interanual.
- 4/4 pruebas Python de configuración de carpetas de respaldo exitosas.
- Compilación Vite de producción exitosa con las versiones de dependencias principales coincidentes con el lockfile. No se incluyó node_modules ni dist en los ZIP.
- Comprobación de integridad ZIP, versiones de package.json y package-lock.json, mismos archivos operativos en ambas entregas. Sin cambio de esquema, nombre de proyecto Compose ni volúmenes.
- Limitaciones: no se pudo iniciar Chromium en el entorno (falta su ejecutable), por lo que no se completó la prueba visual en navegador; no se dispone de Docker/MySQL del usuario y los PDF/XLSX no se abrieron con datos reales. El test de preparación de documentos verifica valores, no la ejecución final de Excel/PDF. No se certifica funcionamiento en producción hasta efectuar la prueba local.

## Datos previos

Se mantienen las tablas, registros, credenciales y respaldos; los indicadores se calculan al consultar. No se inventan actividades del pasado. En ausencia de una instantánea histórica de ítems, el denominador de registros operativos previos usa las áreas e ítems activos que aún existen; si se eliminaron asignaciones, hubo cambios de catálogo o existen marcas huérfanas antiguas, no es posible reconstruir el alcance original con certeza. Las importaciones Excel anteriores conservan cifras y trazabilidad; verificar que su denominador original corresponda a actividades asignadas antes de comparar con la métrica corregida. Los análisis interanuales siguen limitados a meses cerrados; para el mes actual usar Resumen/Historial mensual.

## Validación en tu instalación

1. Crea respaldo integral verificado y guarda la carpeta anterior. Extrae el ZIP en una carpeta nueva, conserva .env, setup/ y ubicación de respaldos; no uses docker compose down -v. Inicia Docker Desktop y ejecuta INICIAR_MAC.sh o INICIAR_WINDOWS.bat.
2. Comprueba versión 1.16.8. Selecciona la fecha y sede de tu prueba anterior, sin reiniciar ni volver a marcar tareas.
3. Comprueba que cada trabajador con todas sus actividades realizadas tiene 100% en Checklist y Resumen, y que Completados cuenta a todos los trabajadores completos de mañana/tarde. Si noche tiene programación pero todavía no comenzó, debe figurar como No iniciado y no disminuir el cumplimiento.
4. Abre Reportes de Limpieza tanto desde Checklist como desde el centro. Verifica totales de actividades, estados del personal, fecha y sede; abre el PDF y exporta a Excel, con y sin gráficas. Comprueba el mismo numerador y denominador.
5. En una fecha de prueba (no cambiar registros de producción sin autorización), deja una actividad pendiente en una zona y otra zona completa: el trabajador no debe figurar completo. Marca No realizado con autorización y motivo: no debe aumentar el porcentaje. Corrige la actividad y comprueba la actualización automática.
6. Revisa historial mensual: selecciona el día exacto y comprueba cifras; compara un mes cerrado en Análisis histórico. Prueba también modo claro/oscuro y móvil. Si encuentras una discrepancia, conserva datos y envía fecha, sede, turno, cantidad asignada y cantidad completada; no es necesario compartir datos personales de trabajadores.
