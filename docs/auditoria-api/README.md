# Auditoría de integración y preparación de la demo

22 de diciembre de 2026 · Frontend local sobre `2de4efc` · Backend `4327652`, PR #89

**Dictamen.** Se puede mostrar una demo de consulta con tres perfiles sobre los datos locales. Para una demo de principio a fin falta completar los circuitos de evidencias, promoción y atención de alertas. La aprobación de fichas necesita además una solicitud pendiente en los datos de demostración.

[Abrir la matriz interactiva](cobertura.html) · [Abrir el inventario para Excel](operaciones.csv) · [Ver cada operación sin uso](pendientes.md) · [Seguir el guion por rol](demo.md)

## 1. Errores y riesgos de la versión revisada

| Prioridad | Hallazgo y efecto | Resultado o corrección propuesta |
|---|---|---|
| Alta | Los siete estados antiguos y el formulario sin causa generaban etiquetas equivocadas y solicitudes inválidas. Solo se habilitaba el cambio desde activos. | Corregido en `students/constants/status.ts`, formulario, directorios, dashboard y bitácora. El estudiante suspendido vuelve a activo sin causa. Un retiro voluntario queda cerrado. |
| Alta | El permiso `benefit:reverse` se descartaba. La interfaz podía ofrecer cambios que el rol no podía realizar. | Se incorporó el permiso. El administrador puede registrar pérdida únicamente después de una suspensión con causa SUSPENSION. ADMIN y SUPERVISOR pueden revertirla a SUSPENDED/SUSPENSION. El supervisor no realiza otros cambios. El operador no registra egresos ni pérdidas. Ver `beneficiaries/rules/status-transitions.ts` y `mayRequestStatusChange` del backend. |
| Alta | Un solo plan ANNULLED podía invalidar la página entera. No había acciones para el acta. | Se admite Anulado y se integraron cierre, consulta de horas y evidencias, reapertura y anulación. Cerrar requiere ADMIN y confirmación de requisitos. Reabrir y anular requieren ADMIN o SUPERVISOR. Un acta reabierta deja de aparecer. |
| Alta | La bitácora validaba ocho acciones de diez. Al aparecer REPORT_DOWNLOAD o EVIDENCE_DOWNLOAD se rechazaba toda la página. | Corregido en `audit/auditService.ts` y probado con ambos tipos en la misma página. |
| Alta | El operador con configuración delegada veía la edición del catálogo global. El historial de planes intentaba leer usuarios sin autorización. | Se separó la edición global de la asignación local en las páginas, el inicio y la paleta. La resolución de autores por ID exige gestión de usuarios. |
| Alta | Sin recorrido de evidencias, una actividad registrada no basta para cerrar la condonación. | Pendiente. Antes de emitir el acta deben existir horas suficientes, evidencia aceptada, ninguna pendiente y los demás planes resueltos. Mostrar cada requisito y el motivo concreto de un 409. |
| Alta | La importación ofrece una plantilla estática de diez columnas con ID del programa. El backend ofrece once con sexo y nombre del programa. | Pendiente. El formato anterior sigue admitido. Migrar descarga y validación juntas, evitar reescribir el ZIP en el cliente y conservar los mismos bytes al validar e importar. Reutilizar Idempotency-Key por intento lógico. |
| Media | La vista de supervisor podía confundir observaciones privadas con datos sin diligenciar. | La ficha explica la reserva y oculta los dos campos. Riesgo conserva nivel y puntaje si no llegan indicadores. Se comprobó con Chrome. |
| Media | Faltaban las exportaciones institucionales y la gestión de descarga única. | Se agregó `/reportes` con permiso exportar, cuatro tipos, convocatoria, paginación y regeneración. El archivo se considera recibido al terminar el cuerpo HTTP. Un 410 distingue entregado de archivo ausente. El 404 no revela el dueño. El navegador no puede confirmar que se guardó en disco. |
| Media | Los selectores de IES de usuarios solo leen las primeras 100. El listado de planes resuelve nombres con llamadas individuales. | `userService.listIes` debe paginar. En Chrome se observaron 12–13 solicitudes al entrar a planes, incluidas consultas de beneficiarios. Incorporar un resumen de beneficiario en el listado o consulta por lote. Conservar alcance por IES. |
| Media | Algunas vistas escalan con el volumen total. | El filtro por programa de planes trae listas completas. La búsqueda de bitácora por nombre descarga hasta 2.000 filas y no cubre el historial previo. Solicitar filtros de servidor. Reportes consulta la página cada 5 s durante el procesamiento. Consultar por ID y pausar en segundo plano. |
| Media | Hay lógica de seguimiento duplicada y respuestas sin validación en ejecución. | El antiguo `followUpService.create/saveDraft` lanza errores y su modal ya no se abre. El flujo válido usa `TrackingRecordModal`. Unificar mutaciones de cierre con `closureService`. Aplicar validación de esquema también a las respuestas individuales de beneficiarios y escrituras de periodos y programas. |
| Entorno | El host con Node 22.14 no cumple los requisitos de React Router ni de las dependencias de Testcontainers. A la instalación local del backend le falta redis. | Se probaron dependencias del lockfile en una copia temporal y se usó Node 24 para integración y segunda validación del frontend. La instalación del usuario quedó intacta. |

La recuperación ya lee el parámetro `token` y envía `POST /api/v1/auth/reset-password` con `token` y `newPassword`. En Chrome, con respuesta simulada, un token codificado con caracteres especiales llegó intacto y hubo redirección al login. No se envió correo real ni se midió la latencia de cuentas existentes e inexistentes.

## 2. Cobertura y criterio de conteo

Se obtuvo [el contrato local en ejecución](http://localhost:3000/api/docs-json) y se comparó como JSON con [el OpenAPI del backend](../../../bdv-backend/docs/openapi.json). Coinciden. La unidad es el par método y ruta normalizada. Se excluyeron pruebas, comentarios, servicios sin llamadas desde la interfaz y archivos estáticos. Una llamada reutilizada suma una vez. Las rutas de infraestructura permanecen en el denominador general. La sesión usa además `GET /api/v1/csrf-token`, ausente en OpenAPI. Conviene documentarlo.

| Corte | Conexiones | Alcance |
|---|---:|---|
| Integración HU-08 en 2de4efc | 81 de 136 | Antes de las cuatro operaciones del acta y tres de reportes |
| Copia de trabajo | 88 de 136 · 64,7 % | 35 GET, 39 POST, 14 PATCH en 69 de 109 rutas |
| Funcionales | 88 de 134 · 65,7 % | 45 sin integrar y una con servicio sin pantalla |
| Operación técnica | 2 | Salud y disponibilidad. Conviene mantenerlas fuera del menú |

La columna de roles refleja quién puede acceder según el contrato, la tabla del README del backend y las restricciones de cada servicio. Una conexión no demuestra que todos los roles autorizados completen el recorrido. La cobertura de operaciones no equivale al porcentaje de producto terminado.

| Área | Conectadas / disponibles | Falta |
|---|---:|---|
| Sesión, usuarios, bitácora | 12 / 12 | Verificar correo real y descarga en bitácora |
| IES, programas y periodos | 23 / 23 | Ensayar la cadena de cierres con datos preparados |
| Beneficiarios e importación | 7 / 8 | Plantilla oficial |
| Modelos | 9 / 11 | Nueva revisión y detalle de asignación |
| Fichas y bienestar | 15 / 18 | Historial de nota, detalle e historial de indicadores |
| Planes y evidencias | 15 / 20 | Cinco acciones sobre archivos |
| Inicio, riesgo y alertas | 4 / 15 | Evolución, políticas, lista de estudiantes y atención de alertas |
| Promoción | 0 / 13 | Evaluación, ajustes, excepciones, ejecución, plan de mejora |
| Autorreporte | 0 / 10 | Banco, versiones, respuestas y exportación |
| Reportes | 3 / 4 | Estado individual de un trabajo |

## 3. Evidencia de verificación

- Chrome contra el frontend de desarrollo y la API local, con las tres cuentas de demostración. Se consultaron pantallas y se abrieron detalles. No se alteraron registros de negocio, no se descargaron reportes reales de un solo uso y no se enviaron notificaciones.
- Frontend con 361 pruebas en 46 archivos, TypeScript y compilación de producción. El 410 tras una descarga y la regeneración se comprobaron con respuestas controladas. Una interrupción al leer el archivo permite reintentar dentro de las 24 horas desde su generación.
- Backend con 1.543 pruebas unitarias y 206 HTTP en 22 suites. En una segunda ejecución HTTP aislada se registraron solo método, ruta normalizada y código. De 136 operaciones se observaron 125, con 114 que alcanzaron al menos un 2xx. De las 88 conectadas, 76 tuvieron algún 2xx en esas suites. La última columna del CSV diferencia los códigos observados de los documentados.
- En esas pruebas HTTP, las filas 3, 39–42, 49, 51, 64, 66, 74, 124 y 134 conectadas no tuvieron 2xx. Las lecturas de bitácora, periodos, tablero y reportes sí funcionaron en el navegador local. Un 404 al consultar un plan cumplido sin acta vigente es esperado. El 503 de disponibilidad en el entorno de prueba no se reprodujo en la API local. Ambos controles de salud locales devolvieron 200.
- La evidencia de pruebas de la API no acredita por sí sola navegación, formularios ni persistencia desde el navegador. El [guion de la demo](demo.md) separa las comprobaciones realizadas de los pasos por ensayar.

## 4. Orden propuesto

1. **P0 · 25 operaciones.** Integrar las cinco de evidencias para terminar el ciclo de condonación, las trece de promoción para pasar de cierre a avance o egreso, y las siete de alertas para gestionar casos hasta su resolución.
2. **P1 · 15 operaciones.** Plantilla, revisión de modelos, historial académico, riesgo por estudiante, seguimiento de exportaciones, bienestar y administración de autorreportes. Usar el detalle de riesgo para navegar desde los indicadores del inicio.
3. **P2 · 6 operaciones.** Detalles complementarios, políticas y portal estudiantil. El portal puede prepararse con datos precargados para la demo de los tres perfiles internos.

En cada entrega verificar permisos, estado vacío, errores, cancelación, doble envío, actualización al reabrir, aislamiento entre IES y registro en bitácora cuando corresponda. La prioridad es una propuesta para cerrar circuitos demostrables.

## 5. Pruebas de persistencia con PostgreSQL

Las 11 suites funcionales corrieron en bases desechables de Testcontainers con Node 24.24.0. El primer ensayo con el código original dejó 93 pruebas aprobadas, 3 fallidas y 36 sin ejecutar por un fallo al preparar datos. Después de corregir exclusivamente las pruebas en la copia temporal, **pasaron 132 de 132**. Se incluyeron beneficiarios, seguimiento, bienestar, autorreportes, alertas, promoción, modelos, usuarios, IES y periodos, reportes y planes.

| Archivo bajo `bdv-backend/app/test` | Diagnóstico y ajuste comprobado |
|---|---|
| `alerts.integration-spec.ts` | PostgreSQL deducía dos tipos para $1. Se especificaron los tipos de estado y causa del esquema de la IES. |
| `self-reports.integration-spec.ts` | El mismo conflicto con $5 impedía crear los datos de los 36 casos. Se tiparon los valores. |
| `academic-tracking.integration-spec.ts` | El programa heredaba una excepción de un caso anterior. Se creó un programa independiente para probar la asignación general de la IES. |
| `condonation-plans.integration-spec.ts` | La denegación al operador se lanza antes de devolver la promesa. Se adaptó la aserción conservando el 403 y se limpió la causa al restaurar ACTIVE. Se comprobó cierre, reapertura, anulación y concurrencia. |

El [parche de pruebas](pruebas-backend.patch) pasó `git apply --check` en el backend y queda sin aplicar en ese repositorio. No cambia servicios, contratos, permisos ni datos persistentes. Los resultados de las 132 pruebas requieren esos ajustes. No se ejecutaron las suites de infraestructura ajenas a estos 11 módulos.
