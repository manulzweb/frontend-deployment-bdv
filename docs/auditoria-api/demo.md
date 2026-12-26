# Guion de verificación con API real

[Volver a la auditoría](README.md) · [Buscar por rol y operación](cobertura.html) · [Consultar los faltantes](pendientes.md)

## Preparación

Usar [el frontend local](http://localhost:5173) y [la disponibilidad de la API](http://localhost:3000/health/ready). Confirmar las dependencias antes de iniciar. Las cuentas y la contraseña de desarrollo corresponden a [los datos de demostración](../../../bdv-backend/specs/seeders.md). No copiar credenciales al informe. Usar sesiones separadas y datos sintéticos.

| Perfil | Cuenta de demostración | Evidencia observada en Chrome |
|---|---|---|
| Administración | `admin@example.com` | Inicio con 451 estudiantes, 401 activos y 50 inactivos. Usuarios, bitácora e importación accesibles. La bandeja inicial de cierres tenía cero solicitudes. |
| Supervisión | `supervisor@example.com` | Alcance global. Abrió beneficiario, explicación de riesgo y datos del periodo. Se mostró la reserva de bienestar y se ocultaron observaciones y recomendaciones. |
| Operación IES | `operator.uninorte@example.com` | Inicio con 151 estudiantes de la IES, 135 activos y 16 inactivos. Instituciones redirigió a sus programas. Se ofreció suspender, congelar y retirar al activo. |

Los conteos son una instantánea. La base contiene registros adicionales frente al ejemplo de semillas. En los tres perfiles se verificaron login, renovación, identidad, tablero, directorios, ficha académica, riesgo, periodos, modelos, planes y listado de reportes. La explicación de riesgo y la consulta de ficha por beneficiario y periodo devolvieron 200 en los tres. Se observó el campo de notas privadas en los roles con acceso, aunque las fichas de muestra tenían texto nulo.

## Recorrido que se puede mostrar ahora

1. Entrar como operador. Abrir Beneficiarios, buscar un activo y abrir su ficha. Revisar cortes, datos del periodo y resumen. Abrir «Ver cómo» en riesgo. Comprobar que el menú de estados no ofrece pérdida ni egreso manual. Salir sin guardar.
2. Entrar como supervisor y consultar la misma persona. Comparar el nivel de riesgo y el puntaje disponible. Verificar el aviso de privacidad, abrir un plan y consultar reportes. No presentar una anulación si el plan ya está cumplido.
3. Entrar como administrador. Abrir Usuarios, Bitácora, Cierre de fichas y Plan de condonación. Para ver fichas existentes si la cola está vacía, cambiar el filtro de estado. Un plan cumplido sin acta puede devolver 404 en la consulta del acta. El plan sigue visible.
4. Para mostrar cambios persistentes, preparar primero los casos de la siguiente tabla en una base de demostración aislada. Las pruebas de escritura automatizadas usaron entornos de prueba. No se ejecutaron estos cambios en la base compartida.

## Matriz de recorridos y criterios de aceptación

Los números corresponden al CSV. «Lectura» indica que se abrió al menos una vista del flujo en Chrome. «Ensayar» indica que hay interfaz y falta ejecutar la secuencia completa de escritura desde el navegador. «Pendiente» identifica una dependencia de interfaz sin conectar.

| Operaciones | Perfil y preparación | Recorrido correcto y resultado comprobable | Estado |
|---|---|---|---|
| 4–9 | Tres cuentas y buzón de pruebas | Entrar, renovar, consultar sesión y salir. Solicitar recuperación, abrir el enlace, cambiar contraseña e iniciar sesión de nuevo. Misma respuesta pública para correo no registrado. | Login real. Reset simulado. Falta buzón real. |
| 18–27, 28–32 | Admin con NIT y correo sintéticos únicos | Crear IES y programa, registrar operador con esa IES, editar datos, consultar totales y verificar que otro operador no vea la institución ajena. | Lectura y ensayar |
| 61–71 | Admin y operador con delegación | Crear modelo desde plantilla, editar borrador, publicar y asignar para el periodo. Verificar que el operador solo asigne en su alcance. Una revisión nueva conserva la versión vigente hasta su publicación y asignación. | Lectura y ensayar. Pendientes 67 y 71 |
| 48–54 | Admin con calendario válido | Crear periodo, fijar plazos y ventanas, abrir y comprobar que los activos con modelo tengan ficha. Verificar alcance de la IES. | Lectura y ensayar |
| 10–17 | Operador o admin con un programa activo | Registrar un beneficiario, comprobar ficha y editar datos. Validar un XLSX y confirmar una sola importación de filas válidas. Repetir con duplicados sin duplicar altas. | Lectura y ensayar. Pendiente 15 |
| 14 | Operador con activo y fechas válidas | Suspender o congelar y reactivar sin causa. Verificar que cambie de directorio y que la bitácora conserve el motivo. Usar otra persona para retiro voluntario definitivo. | Opciones verificadas, guardado por ensayar |
| 14 | Admin, supervisor y caso de suspensión real | Admin registra pérdida. Supervisor revierte a suspensión. Verificar que no ofrezca otras transiciones. No enviar CONDONATION como cambio manual. | Reglas unitarias y ensayar |
| 72–79 | Operador con periodo abierto y modelo asignado | Abrir ficha, guardar borrador, enviar cortes en orden, corregir con motivo y guardar métricas. Revisar nota final y estado académico. Comprobar observaciones si hay riesgo e inglés cuando aplique. | Lectura y ensayar. Pendiente historial 78 |
| 112–118 | Admin y operador con ficha editable | Configurar frecuencia antes de la primera medición, registrar indicador y corregir con causa. Verificar que supervisor no acceda a mediciones individuales. | Restricción verificada. Pendientes 116 y 118 |
| 80–82 | Operador y admin con cortes enviados | Operador solicita cierre. Admin devuelve con comentario. Operador corrige y solicita otra vez. Admin aprueba y verifica que la ficha quede cerrada. | Ensayar. Preparar una solicitud |
| 52–60 | Operador y admin con IES en periodo abierto | Ampliar plazo, solicitar cierre de IES, rechazar con motivo, volver a solicitar y aprobar. Cerrar periodo global y comprobar reapertura con motivo y nuevo plazo en un caso separado. | Lectura y ensayar |
| 83–88, 124–128 | Tres roles y estudiante evaluado | Abrir indicador, identificar estudiante, explicar riesgo y validar privacidad. Admin u operador recalcula con motivo. Admin gestiona políticas. | Explicación verificada. Pendientes 83, 87, 88, 125–128 |
| 125–132 | Operador, supervisor y alerta abierta | Consultar historia. Asignar acción, completar o reabrir, cerrar alerta con motivo y comprobar la trazabilidad desde supervisión. | Pendiente |
| 89–101 | IES o periodo cerrado, casos normal y excepcional | Evaluar, revisar y ajustar con motivo. Solicitar excepción y decidirla como admin. Ejecutar una sola vez y verificar semestre siguiente, egreso o plan de mejora según el resultado. | Pendiente |
| 33–38, 43–47 | Operador y supervisor con beneficiario elegible | Proponer plan, enviar a revisión, rechazar, corregir, reenviar y aprobar. Consultar versiones, registrar actividades, presentar informe y evaluar cumplimiento. | Lectura y ensayar |
| 119–123 | Operador y supervisor con actividad ejecutada | Subir soporte, consultar y descargar, rechazar con motivo, reemplazar y aceptar. Verificar contadores y restricción de otra IES. | Pendiente |
| 39–42 | Admin y supervisor con egresado, horas cumplidas, evidencia aceptada y sin pendientes | Cerrar, revisar horas y evidencias del acta y confirmar GRADUATED/CONDONATION. Reabrir con motivo, confirmar GRADUATED/GRADUATION y ausencia de acta. Anular otro plan no cumplido. | Consulta sin acta verificada. Ensayar ciclo con soportes precargados |
| 102–111 | Admin con banco de preguntas, ventana abierta y estudiante de prueba | Publicar versión, diligenciar durante la ventana y consultar resultados autorizados. Exportar Excel de autorreportes. Para la demo interna se pueden preparar respuestas previamente. | Pendiente |
| 133–136 | Tres perfiles con permiso de exportar | Generar reporte acotado, esperar READY y descargar una vez. Confirmar DELIVERED y regenerar. Si se corta antes de recibirlo, reintentar dentro de 24 h. Verificar FAILED para más de 100.000 filas en pruebas. | Listado real. Descarga y errores simulados. Pendiente 135 |
| 3 | Admin después de cada escritura | Filtrar por usuario, entidad y fecha. Validar motivo, antes y después y descargas registradas. | Lectura y ensayar con escrituras |

## Criterio de salida

Una demostración completa requiere verificar el resultado persistido de cada paso de escritura después de recargar, consultar desde el segundo perfil y contrastar con bitácora cuando aplique. Conservar solo los identificadores sintéticos y los resultados. Evitar repetir cierres, promociones o descargas consumidas para fabricar una demostración.
