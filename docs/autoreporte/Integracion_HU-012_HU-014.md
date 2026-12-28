# Integración de bienestar, proyecto de vida y autorreportes (HU-012 y HU-014)

## Enfoque funcional

Los autorreportes y el seguimiento de bienestar y proyecto de vida deben estar integrados funcionalmente, pero mantenerse como módulos independientes en el backend.

No se requiere importar manualmente los autorreportes mediante Excel. El sistema debe consultar automáticamente la información registrada por el estudiante y mostrarla dentro del seguimiento integral del beneficiario.

## Responsabilidades de cada módulo

| Característica | HU-012: Bienestar y proyecto de vida | HU-014: Autorreportes |
|---|---|---|
| Responsable del registro | Operador IES | Estudiante |
| Fuente de información | Evaluación del operador | Respuestas del estudiante |
| Periodicidad | Configurable | Ventanas de marzo, junio, septiembre y diciembre |
| Información | Indicadores y observaciones | Respuestas y tendencia general |
| Correcciones | Auditadas y autorizadas | Envío bloqueado después de diligenciar |
| Integración con riesgo | Sí | Sí |

## Integración esperada

1. El estudiante diligencia el autorreporte durante una ventana habilitada.
2. El backend guarda las respuestas, la versión del formulario, el periodo, la ventana, la fecha y la tendencia calculada.
3. El operador consulta el seguimiento de bienestar y encuentra los resultados de autorreportes del beneficiario, según sus permisos.
4. El operador registra sus propios indicadores y observaciones sin modificar las respuestas del estudiante.
5. El motor de riesgo evalúa ambas fuentes de información conforme a las reglas aprobadas y genera las alertas correspondientes.
6. La ficha integral conserva la evolución histórica del beneficiario.

## Estado de la implementación

| Funcionalidad | Estado |
|---|---|
| Registro independiente de bienestar | Implementado |
| Registro independiente de autorreportes | Implementado |
| Asociación al beneficiario y al periodo | Implementado |
| Integración con el motor de riesgo | Implementada; requiere validación de reglas oficiales |
| Consulta individual de historiales | Implementada |
| Consulta consolidada dentro del seguimiento | Incompleta |
| Comparación entre ventanas | Pendiente |
| Interfaz integrada del operador | Pendiente |

## Pendientes de integración

- [ ] Recuperar automáticamente los resultados de autorreportes del beneficiario y periodo.
- [ ] Exponer la ventana, fecha, tendencia y estado de diligenciamiento.
- [ ] Integrar el historial de autorreportes en la ficha de seguimiento.
- [ ] Comparar la tendencia actual con la anterior, conforme a una regla aprobada.
- [ ] Identificar las ventanas pendientes y las no diligenciadas.
- [ ] Validar la evaluación conjunta de riesgo sin duplicar señales.
- [ ] Mantener las respuestas originales inalterables.
- [ ] Respetar los permisos de acceso por rol, beneficiario e IES, evitando exponer puntajes, respuestas y observaciones sensibles a usuarios no autorizados.
- [ ] Coordinar el contrato de consumo con el frontend.
- [ ] Implementar pruebas unitarias, E2E y de integración de los flujos conjuntos.

## Alcance de la carga de archivos

La HU-014 no implementa actualmente la carga de archivos adjuntos ni la importación masiva de autorreportes por Excel. El apartado F8 del diseño funcional no exige expresamente dichas funcionalidades. Si el Product Owner las solicita, deben definirse como requisitos adicionales; para evidencias adjuntas se recomienda reutilizar el módulo de evidencias existente.

La carga de archivos en **Proyecto de vida** pertenece al seguimiento de HU-012, no al autorreporte. La interfaz la asocia a la ficha del beneficiario y al periodo mediante el módulo de evidencias existente; por tanto, no modifica ni adjunta archivos a las respuestas inmutables de HU-014.

## Sustento funcional

El apartado 7 del documento de diseño funcional, «Vista integral del estudiante», incluye indicadores, entrevistas, autorreportes y tendencia dentro de la pestaña de bienestar y proyecto de vida. Esto sustenta su visualización conjunta, sin exigir que ambas historias compartan tablas o mecanismos de registro.

## Conclusión

La solución propuesta es integrar automáticamente los datos de ambos módulos dentro de la ficha integral, reutilizando las consultas existentes o añadiendo un contrato consolidado previa coordinación con el frontend. No se deben duplicar las respuestas de autorreportes en las tablas de bienestar ni transferirlas manualmente mediante archivos.

**Alcance de la revisión:** análisis estático del backend actualizado y del diseño funcional. Los flujos y reglas de riesgo requieren validación integral; no se han modificado archivos del repositorio ni ejecutado nuevas pruebas en esta revisión.
