# Operaciones pendientes

Los números identifican filas de [la matriz completa](operaciones.csv). Las 46 operaciones funcionales pendientes incluyen un servicio sin interfaz. Las dos comprobaciones de salud se conservan fuera del panel. Los roles indican acceso de la API, sujeto a permisos, alcance y estado.

## P0 · Ciclos de negocio incompletos

| N.º | Método y ruta | Roles | Dónde usarla |
|---|---|---|---|
| 89 | `POST /api/v1/promotion-evaluations` | Admin, Operador | Promoción → Evaluar periodo cerrado por IES |
| 90 | `GET /api/v1/promotion-evaluations` | Admin, Supervisor, Operador, Estudiante | Promoción → Bandeja de evaluaciones |
| 91 | `GET /api/v1/promotion-evaluations/{id}` | Admin, Supervisor, Operador | Promoción → Resultado y motivos por estudiante |
| 92 | `PATCH /api/v1/promotion-evaluations/{id}/adjustment` | Admin, Operador | Promoción → Ajustar clasificación con justificación |
| 93 | `POST /api/v1/promotion-exceptions` | Admin, Operador | Promoción → Solicitar excepción desde el resultado |
| 94 | `GET /api/v1/promotion-exceptions` | Admin, Supervisor, Operador, Estudiante | Promoción → Bandeja de excepciones |
| 95 | `GET /api/v1/promotion-exceptions/{id}` | Admin, Supervisor, Operador | Promoción → Expediente de la excepción |
| 96 | `POST /api/v1/promotion-exceptions/{id}/approve` | Admin | Administración → Aprobar excepción |
| 97 | `POST /api/v1/promotion-exceptions/{id}/reject` | Admin | Administración → Rechazar excepción con motivo |
| 98 | `POST /api/v1/promotions/execute` | Admin, Operador | Promoción → Confirmar ejecución y actualizar semestre o egreso |
| 99 | `GET /api/v1/promotions` | Admin, Supervisor, Operador, Estudiante | Promoción → Historial de ejecuciones |
| 100 | `GET /api/v1/promotions/{id}/improvement-plan` | Admin, Supervisor, Operador, Estudiante | Ficha → Promoción → Plan de mejora |
| 101 | `GET /api/v1/promotions/{id}` | Admin, Supervisor, Operador, Estudiante | Promoción → Detalle de la decisión ejecutada |
| 119 | `PATCH /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/review` | Admin, Supervisor | Plan → Evidencias → Aceptar o rechazar con motivo |
| 120 | `POST /api/v1/beneficiaries/{beneficiaryId}/evidences` | Admin, Operador, Estudiante | Plan → Actividad → Adjuntar soporte |
| 121 | `GET /api/v1/beneficiaries/{beneficiaryId}/evidences` | Admin, Supervisor, Operador, Estudiante | Ficha y plan → Listar soportes con estado |
| 122 | `GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}` | Admin, Supervisor, Operador, Estudiante | Evidencias → Detalle y metadatos |
| 123 | `GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/file` | Admin, Supervisor, Operador, Estudiante | Evidencias → Descargar archivo autorizado |
| 125 | `GET /api/v1/alerts` | Admin, Supervisor, Operador | Riesgo → Bandeja de alertas por IES y periodo |
| 126 | `GET /api/v1/alerts/{id}/history` | Admin, Supervisor, Operador | Alerta → Cronología |
| 127 | `POST /api/v1/alerts/{id}/close` | Admin, Operador | Alerta → Cerrar con motivo |
| 129 | `GET /api/v1/alerts/{id}/actions` | Admin, Supervisor, Operador | Alerta → Acciones de seguimiento |
| 130 | `POST /api/v1/alerts/{id}/actions` | Admin, Operador | Alerta → Registrar responsable y acción |
| 131 | `PATCH /api/v1/alerts/{id}/actions/{actionId}` | Admin, Operador | Acción → Actualizar, completar o reabrir |
| 132 | `GET /api/v1/alert-actions` | Admin, Supervisor, Operador | Inicio → Tareas pendientes por responsable |

## P1 · Continuidad, trazabilidad y gestión

| N.º | Método y ruta | Roles | Dónde usarla |
|---|---|---|---|
| 15 | `GET /api/v1/beneficiaries/import/template` | Admin, Operador | Beneficiarios → Cargar Excel. Sustituir el archivo estático y enviar el original con nombre del programa y sexo. |
| 67 | `POST /api/v1/grading-model-versions` | Admin | Modelos → Modelo publicado → Crear revisión en borrador |
| 78 | `GET /api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}/history` | Admin, Supervisor, Operador, Estudiante | Ficha → Cortes → Historial de correcciones y motivos |
| 83 | `GET /api/v1/beneficiaries/{beneficiaryId}/risk-assessments` | Admin, Supervisor, Operador, Estudiante | Ficha → Riesgo → Evolución por periodo y dimensión. Conectar riskService.history. |
| 102 | `GET /api/v1/self-report-questions` | Admin | Administración → Autorreporte → Banco de preguntas |
| 103 | `GET /api/v1/self-report-questions/{id}` | Admin | Autorreporte → Vista previa de una pregunta |
| 104 | `GET /api/v1/self-report-forms` | Admin | Autorreporte → Versiones del formulario |
| 105 | `POST /api/v1/self-report-forms` | Admin | Autorreporte → Publicar versión |
| 106 | `GET /api/v1/self-report-forms/{id}` | Admin | Autorreporte → Vista previa de la versión |
| 109 | `GET /api/v1/self-reports` | Admin, Supervisor, Operador, Estudiante | Seguimiento → Autorreportes por periodo |
| 110 | `GET /api/v1/self-reports/{id}` | Admin, Supervisor, Operador, Estudiante | Ficha → Autorreporte → Respuestas permitidas |
| 111 | `GET /api/v1/self-report-exports` | Admin, Supervisor, Operador | Reportes → Excel de autorreportes con filtros |
| 118 | `GET /api/v1/beneficiaries/{beneficiaryId}/wellbeing-indicators` | Admin, Operador | Ficha → Bienestar → Historial entre periodos |
| 128 | `GET /api/v1/dashboard/students` | Admin, Supervisor, Operador | Inicio → Abrir estudiantes del indicador de riesgo |
| 135 | `GET /api/v1/report-exports/{id}` | Admin, Supervisor, Operador | Reportes → Consultar solo el trabajo pendiente hasta que finalice, sin recargar la página completa |

## P2 · Detalle, configuración y portal estudiantil

| N.º | Método y ruta | Roles | Dónde usarla |
|---|---|---|---|
| 71 | `GET /api/v1/ies/{iesId}/grading-model-assignments/{id}` | Admin, Supervisor, Operador | Instituciones → Modelo asignado → Ver detalle y vigencia |
| 87 | `GET /api/v1/risk-policies/{scope}` | Admin | Administración → Riesgo → Consultar política global o por IES |
| 88 | `PATCH /api/v1/risk-policies/{scope}` | Admin | Administración → Riesgo → Guardar política y verificar reglas efectivas |
| 107 | `GET /api/v1/self-report-availability` | Estudiante | Portal estudiante → Ventana vigente |
| 108 | `POST /api/v1/self-reports` | Estudiante | Portal estudiante → Enviar respuestas |
| 116 | `GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}` | Admin, Operador | Proyecto de vida → Detalle de la medición antes de corregir |

## Operación · Comprobaciones externas

| N.º | Método y ruta | Roles | Dónde usarla |
|---|---|---|---|
| 1 | `GET /health` | Infraestructura | Monitor de servicio fuera del panel |
| 2 | `GET /health/ready` | Infraestructura | Verificación previa a la demo y despliegue |

## Mejoras futuras (requieren cambios en backend)

### Reportes: filtro de convocatoria por rango de años
- **Estado actual:** `POST /api/v1/report-exports` solo acepta un entero único (`cohortYear`), filtrado con `b.cohort_year = $cohortYear` en `bdv-backend/app/src/modules/reports/dao/report-query.ts`. En el frontend (`app/modules/reports/ReportsPage.tsx`) se muestra un `<select>` dinámico con los años disponibles desde la convocatoria mínima hasta la máxima registrada.
- **Cambio propuesto:** permitir filtrar por un rango de convocatorias (por ejemplo `2026–2027`):
  - **Backend (`bdv-backend`):** agregar campos opcionales `cohortYearFrom` y `cohortYearTo` (validando `cohortYearFrom <= cohortYearTo` y compatibilidad con `cohortYear`) en `report-export.schema.ts`, actualizar la consulta SQL en `report-query.ts` y reflejar el rango en la hoja de filtros de `report-columns.ts`.
  - **Frontend (`bdv-frontend`):** reemplazar el selector único en `ReportsPage.tsx` por dos selectores (`Desde` y `Hasta`) y actualizar `filters` en `reportService.ts` junto con `reportService.test.ts` y la etiqueta del historial de exportaciones.
