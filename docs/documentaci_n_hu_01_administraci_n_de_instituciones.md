# HU-01: Administración de Instituciones de Educación Superior (IES)

* **Rama:** `feat/hu-01-admin-instituciones`

* **Módulo:** `app/modules/institutions/`

* **Referencia funcional:** Flujo F1 (*Configuración de IES, programas y modelo de calificación*) y Alcance del MVP (Sprint 1).

## 1. Objetivo

Implementar el módulo administrativo para gestionar el directorio de Instituciones de Educación Superior (IES) vinculadas al programa **Beca de tu Vida**, siguiendo el principio de *configuración sobre código* e integrándolo sobre la arquitectura oficial de `DashboardLayout` y `Sidebar` de la rama `develop`.

## 2. Funcionalidades implementadas

### Directorio y filtros (`InstitutionsPage`)

* Listado general de instituciones en formato tabla dentro del `DashboardLayout`.

* **Buscador** por nombre de la IES o NIT.

* **Filtro por estado:** `Activa` (`ACTIVE`) y `Borrador` (`DRAFT`).

* **Control de vista por rol (preparado para autenticación):**

  * `ADMIN`: visualiza el directorio completo, filtros, botón de creación y acciones de edición.

  * `OPERADOR_IES`: visualiza únicamente la tarjeta informativa de su propia universidad.

* Manejo de estados de carga (`isLoading`), estado vacío y mensajes de error de conexión con el backend.

### Tabla de instituciones (`InstitutionTable`)

* Columnas: **Nombre**, **NIT**, **Contacto**, **Estado** (`StatusBadge`) y **Acciones**.

* Accesos directos por fila hacia los siguientes módulos del flujo F1:

  * `/institutions/:id/programs` (Programas académicos — HU-02).

  * `/institutions/:id/grading-models` (Modelo de calificación).

* Botón para abrir el modal de edición con los datos precargados.

### Formulario de creación y edición (`InstitutionFormModal`)

* Implementado con **Formik** y validaciones con **Yup** (`institutionSchema.ts`).

* Campos incluidos:

  * **Nombre de la IES** (`name`): obligatorio, mínimo 3 caracteres.

  * **NIT** (`nit`): obligatorio, solo números y guiones.

  * **Contacto** (`contact`): obligatorio (correo o teléfono de enlace).

  * **Tipo de calificación** (`gradingModelType`): obligatorio, selector con las 4 plantillas base del MVP:

    * `WEIGHTED_CUTS` — M1: Cortes ponderados (ej. 30% / 30% / 40%)

    * `ACCUMULATED_CUTS` — M2: Cortes acumulados

    * `PROGRESS_PERCENTAGE` — M3: Porcentaje de avance

    * `SINGLE_FINAL_GRADE` — M4: Nota final única

* **Validación de unicidad de NIT:** captura el error HTTP `409 Conflict` del backend y muestra el mensaje directamente debajo del campo `nit`.

## 3. Estructura de archivos

### Archivos nuevos

```
app/
├── shared/
│   ├── api/
│   │   └── httpClient.ts                     # Cliente HTTP compartido (get, post, put, patch, delete) y clase ApiError
│   └── components/
│       ├── Modal.tsx                         # Modal accesible reutilizable (cierre con Esc)
│       └── StatusBadge.tsx                   # Insignia visual para estados ACTIVE / DRAFT
├── modules/
│   └── institutions/
│       ├── types/
│       │   └── institution.types.ts          # Interfaces Institution, Filters y GradingModelType
│       ├── schemas/
│       │   └── institutionSchema.ts          # Esquema de validación Yup
│       ├── services/
│       │   └── institutionService.ts         # Consumo de endpoints REST de instituciones
│       ├── components/
│       │   ├── InstitutionTable.tsx          # Tabla del directorio con acciones
│       │   └── InstitutionFormModal.tsx      # Modal de creación y edición (Formik)
│       └── pages/
│           └── InstitutionsPage.tsx          # Vista principal del módulo
└── routes/
    └── institutions.tsx                      # Ruta de React Router v7 para /institutions

```

### Archivos existentes modificados (cambios mínimos)

* `app/routes.ts`: se registró `route("institutions", "routes/institutions.tsx")` dentro de `layout("layouts/dashboard-layout.tsx", [...])`.

* `app/components/sidebar.tsx`: se añadió el enlace **Instituciones** (`/institutions`) en la sección **Administración**.

* `app/app.css`: sincronizado con la versión oficial de `develop` (sin conflictos).

### Cliente HTTP compartido (`app/shared/api/httpClient.ts`)

* Centraliza el consumo de la API base (`VITE_API_URL` o `http://localhost:3000/api`), envío de credenciales (`credentials: "include"`), serialización JSON y manejo tipado de errores con `ApiError`.

* Expone atajos para todos los métodos HTTP reutilizables en los demás módulos: `httpClient.get`, `httpClient.post`, `httpClient.put`, `httpClient.patch` y `httpClient.delete`, manteniendo compatibilidad con la llamada directa `httpClient(endpoint, options)`.

## 4. Contrato esperado con el Backend (NestJS)

| Método | Endpoint | Descripción | 
| ----- | ----- | ----- | 
| `GET` | `/institutions?search=&status=` | Lista las IES con filtros opcionales. | 
| `GET` | `/institutions/:id` | Obtiene el detalle de una IES específica. | 
| `POST` | `/institutions` | Crea una nueva IES (retorna `409` si el NIT ya existe). | 
| `PATCH` | `/institutions/:id` | Actualiza los datos de una IES existente. | 

**Payload esperado en `POST` y `PATCH`:**

```json
{
  "name": "Universidad del Atlántico",
  "nit": "890102257-3",
  "contact": "enlace@uniatlantico.edu.co",
  "gradingModelType": "WEIGHTED_CUTS"
}
```

> **Nota para Backend:** El campo `gradingModelType` fue incorporado por requerimiento adicional para asociar la plantilla de calificación desde el alta de la institución.

## 5. Validación técnica

* Sincronización realizada con `origin/develop` sin conflictos pendientes.

* Verificación de tipos ejecutada con `npm run typecheck` (`react-router typegen && tsc`) con **0 errores**.

* Integración visual verificada en `http://localhost:5173/institutions` usando los tokens semánticos de Tailwind CSS v4 (`bg-canvas`, `bg-surface`, `text-ink`, `border-line`, `bg-primary`, `bg-secondary`).