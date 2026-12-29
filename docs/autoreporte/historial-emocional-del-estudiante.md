# Por qué el Estudiante no ve su historial de valoraciones

**Estado:** vigente · **Fecha:** 29/12/2026 · **Decidido por:** responsable del proyecto · **Aplica a:** rol Estudiante, en el frontend

## La regla

No le muestres al Estudiante cómo fue valorado en el pasado:

- **Autorreportes:** ninguna pantalla muestra su tendencia («Muy positiva», «Positiva», «Neutral» o «En alerta»), ni en el historial ni en el último envío.
- **Semáforo de riesgo:** no hay historial de niveles ni de su tendencia («Mejora», «Estable» o «Empeora»).

Que falten estos datos **es intencional**. No es un error ni una tarea pendiente, aunque el backend los entregue.

## Por qué

El autorreporte recoge cómo se sentía el estudiante en un momento concreto. Si después abre su historial y encuentra «En alerta», la aplicación le recuerda una mala racha que quizá ya superó. Lo mismo pasa con una lista de niveles de riesgo altos.

Queremos evitar que:

- reviva un mal momento cada vez que entra a consultar otra cosa;
- sienta que una etiqueta lo define;
- responda con menos sinceridad para no recibir una mala valoración. Eso le quitaría a su institución la posibilidad de acompañarlo a tiempo.

Es una decisión de cuidado hacia el estudiante. No se basa en un estudio ni en una evaluación clínica propia.

## Qué ve cada rol

| Información | Estudiante | Personal autorizado |
|---|---|---|
| Mes y fecha de cada autorreporte | Sí | Sí |
| Respuestas que envió | Sí, son sus propias palabras | Solo el Administrador |
| Tendencia de un autorreporte | **No** | Sí |
| Nivel de riesgo actual | Sí, en Inicio y con un mensaje de apoyo | Sí |
| Historial de niveles de riesgo | **No** | Sí |

La columna del personal indica lo que permite el backend. Algunas de esas pantallas todavía no existen.

La valoración se sigue calculando y guardando. Esta regla solo cambia lo que ve el Estudiante, no el acompañamiento ni las alertas de su institución.

## Dónde se aplica

| Lugar | Qué se dejó fuera |
|---|---|
| `app/modules/self-reports/SelfReportPage.tsx` | Etiqueta de tendencia en el historial y en «Ya enviaste tu autorreporte» |
| `app/modules/self-reports/StudentSelfReportModal.tsx` | Tendencia en el detalle; solo muestra preguntas y respuestas |
| `app/modules/dashboard/StudentDashboardPage.tsx` | Tendencia en «Último autorreporte»; la tarjeta «Mi semáforo» no enlaza a un historial |
| `app/modules/student-tracking/StudentTrackingPage.tsx` | Pestaña Semáforo; solo quedan Notas y Promoción |

El personal usa otra ventana, `app/modules/self-reports/components/SelfReportDetailModal.tsx`, que sí muestra la tendencia. No las unifiques.

**Límite conocido:** el backend todavía envía `trend` en las respuestas de `/self-reports` y `/self-report-availability`, y permite al Estudiante consultar `GET /beneficiaries/{beneficiaryId}/risk-assessments`. No se ve en pantalla, pero sí con las herramientas del navegador. Si la regla debe ser estricta, hay que quitarlo también en el backend.

## Antes de cambiar esta regla

1. Pide la aprobación del responsable del proyecto y, si es posible, la opinión de un profesional de bienestar o psicología.
2. Explica qué gana el estudiante al ver ese dato y por qué no basta con el nivel actual.
3. Si se aprueba, acompaña el dato con un mensaje de apoyo y una forma de pedir ayuda. No muestres una etiqueta suelta.
4. Actualiza este documento en el mismo cambio.

## Instrucciones para asistentes de IA

- NO agregues al rol Estudiante la tendencia de sus autorreportes ni el historial de su nivel de riesgo.
- NO interpretes un campo `trend` sin usar, ni el endpoint `risk-assessments` sin conectar para este rol, como trabajo pendiente.
- NO lo muestres de forma indirecta: colores, iconos, gráficas, notificaciones, textos o exportaciones.
- SÍ puedes mostrar esos datos al personal autorizado, según los permisos del backend.
- Si te piden agregarlo para el Estudiante, menciona este documento y pide confirmación explícita antes de escribir código.
