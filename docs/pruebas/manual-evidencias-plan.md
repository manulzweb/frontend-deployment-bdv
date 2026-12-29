# Manual de pruebas: evidencias del plan de condonación (BDV-016)

## Antes de empezar

- Backend encendido: `http://localhost:3000/health` responde `{"status":"ok"}`.
- Frontend encendido: `http://localhost:5173`, en la rama `feat/evidencias-plan-operador`.
- Tres archivos PDF, Word, JPG o PNG normales, de menos de 10 MB.
- Un Excel cualquiera y un archivo de texto renombrado a `falso.pdf`, para probar los rechazos.
- Usa una ventana de incógnito por rol, así no tienes que cerrar sesión en cada paso.

## Cuentas

Todas usan la misma contraseña: el valor de `SEED_PASSWORD` en el archivo `.env` del backend.

| Rol | Correo |
|---|---|
| Administrador | `admin@example.com` |
| Supervisor | `supervisor@example.com` |
| Operador, Simón Bolívar | `operator.unisimon@example.com` |
| Operador, Universidad de la Costa | `operator.cuc@example.com` |
| Estudiante, Daniela Pérez Mejía | `beca.unisimon.82@example.com` |

## Datos de prueba

| Estudiante | Documento | Estado del plan | Para qué |
|---|---|---|---|
| Daniela Pérez Mejía | 1094002082 | Aprobado, sin archivos | Recorrido completo |
| José David Martínez Acosta | 1094002081 | Rechazado | Subir con el plan rechazado |
| Andrés Díaz Mejía | 1094002060 | En revisión | No debe permitir subir |
| Juan Pablo Arrieta Suárez | 1094002051 | Aprobado, sin archivos | Repetir el recorrido |
| Sofía De la Hoz Reyes | 1094002097 | Aprobado, sin archivos | Repetir el recorrido |

El recorrido completo no se puede deshacer: el egreso es definitivo. Para repetirlo, usa otro estudiante.

## Recorrido completo

### 1. El operador sube un archivo

1. Entra como operador de Simón Bolívar y abre **Plan de condonación**.
2. En **Estudiante** escribe `1094002082`, pulsa **Filtrar** y abre el plan.
3. En **Archivos del plan** pulsa **Subir archivo**.
4. Sin elegir archivo, pulsa **Subir archivo**. Esperado: «Selecciona un archivo.»
5. Elige el Excel. Esperado: «El archivo debe ser PDF, Word o imagen JPG/PNG.»
6. Elige `falso.pdf` y súbelo. Esperado: «El contenido del archivo no corresponde a su extensión.»
7. Elige un PDF real, escribe una descripción y súbelo.

Esperado: aviso «Archivo subido», el archivo aparece **Pendiente de revisión** y el contador de pendientes marca 1.

### 2. El administrador lo rechaza

1. Entra como administrador, busca el mismo plan y pulsa **Revisar** en el archivo.
2. Elige **Rechazar evidencia** y confirma sin motivo. Esperado: «Indica el motivo al rechazar una evidencia.»
3. Escribe el motivo y confirma.

Esperado: el archivo queda **Rechazada** con el comentario, y el contador de rechazadas marca 1.

### 3. El estudiante lo reemplaza

1. Entra como Daniela, abre **Plan de condonación** y su plan.
2. Pulsa **Reemplazar** en el archivo rechazado. Esperado: se ve el motivo del rechazo.
3. Elige otro archivo y confirma.

Esperado: aparece la **Versión 2**, pendiente. La anterior se conserva con «Reemplazada por una versión más reciente» y ya no tiene botón **Reemplazar**. La página no se recarga.

### 4. El operador también puede reemplazar

1. Como administrador, rechaza la versión 2.
2. Como operador, pulsa **Reemplazar** y sube otro archivo.

Esperado: aparece la **Versión 3** y se conservan las dos anteriores.

### 5. El supervisor la acepta

1. Entra como supervisor y abre el plan. Esperado: no ve **Subir archivo** ni **Reemplazar**, pero sí **Revisar**.
2. Acepta la versión 3.

Esperado: 0 pendientes, 1 aceptada y 2 rechazadas.

### 6. Horas e informe

1. Como operador, pulsa **Registrar actividad** y registra 20 horas en la primera actividad.
2. Repite con 20 horas en la segunda. Esperado: 40 h de 40 h, 100 %.
3. Pulsa **Presentar informe** y confirma.

Esperado: el plan queda en **Informe presentado** y desaparece **Subir archivo**. Hazlo solo cuando el archivo ya esté aceptado.

### 7. Evaluación y acta

1. Como administrador, pulsa **Evaluar cierre**, elige **Cumplido** y guarda.
2. Pulsa **Cerrar plan**, escribe el motivo, marca la verificación y confirma. Esperado: no lo permite, porque la estudiante aún no ha egresado.
3. Ve a **Beneficiarios**, busca `1094002082`, abre la ficha y pulsa **Cambiar estado**.
4. Elige **Egreso**, escribe el motivo y pulsa **Confirmar cambio**.
5. Vuelve al plan y repite **Cerrar plan**.

Esperado: aviso «Acta emitida», con 40 de 40 horas y 1 evidencia aceptada.

## Comprobaciones adicionales

| Prueba | Esperado |
|---|---|
| Operador abre el plan de `1094002081` (rechazado) | Ve **Subir archivo** |
| Operador abre el plan de `1094002060` (en revisión) | No ve **Subir archivo** |
| Operador de la Costa busca `1094002082` | No encuentra el plan |
| Administrador abre la ficha de Daniela en **Beneficiarios** | La sección **Evidencias** muestra todas las versiones |
| Descargar cada versión | Se descarga el archivo correcto |
| Repetir el paso 1 en un celular | La ventana se ve completa y los botones responden |

## Cómo reportar un fallo

Indica el rol, el documento del estudiante, el paso, lo que esperabas, lo que ocurrió y una captura.
