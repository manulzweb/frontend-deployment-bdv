# HU-01: Higher Education Institutions (IES) Administration

* **Branch:** `feat/hu-01-admin-instituciones`

* **Module:** `app/modules/institutions/`

* **Functional reference:** Flow F1 (*IES, programs and grading model setup*) and MVP scope (Sprint 1).

## 1. Goal

Build the admin module to manage the directory of Higher Education Institutions (IES) linked to the **Beca de tu Vida** program, following the *configuration over code* principle and built on the official `DashboardLayout` and `Sidebar` architecture from the `develop` branch.

## 2. Implemented features

### Directory and filters (`InstitutionsPage`)

* List of all institutions as a table inside `DashboardLayout`.

* **Search** by IES name or NIT.

* **Status filter:** `Activa` (`ACTIVE`) and `Borrador` (`DRAFT`).

* **Role-based view (ready for authentication):**

  * `ADMIN`: sees the full directory, filters, the create button and edit actions.

  * `OPERADOR_IES`: sees only the info card of their own institution. An operator without an assigned institution sees a "no access" message and no request is sent.

* Loading state (`isLoading`), empty state and backend connection error messages.

### Institutions table (`InstitutionTable`)

* Columns: **Nombre**, **NIT**, **Contacto**, **Estado** (`StatusBadge`) and **Acciones**.

* Per-row shortcuts to the next F1 flow screens (placeholders for now):

  * `/instituciones/:id/programas` (academic programs — HU-02).

  * `/instituciones/:id/modelo` (grading model).

* Button that opens the edit modal with the institution's data preloaded.

### Create and edit form (`InstitutionFormModal`)

* Built with **Formik** and validated with **Yup** (`institutionSchema.ts`).

* Fields:

  * **IES name** (`name`): required, at least 3 characters.

  * **NIT** (`nit`): required, digits and hyphens only.

  * **Contact** (`contact`): required (liaison email or phone).

  * **Grading type** (`gradingModelType`): required, a select with the 4 MVP base templates:

    * `WEIGHTED_CUTS` — M1: weighted cuts (e.g. 30% / 30% / 40%)

    * `ACCUMULATED_CUTS` — M2: accumulated cuts

    * `PROGRESS_PERCENTAGE` — M3: progress percentage

    * `SINGLE_FINAL_GRADE` — M4: single final grade

* **NIT uniqueness check:** catches the backend's `409 Conflict` and shows the message right below the `nit` field.

## 3. File structure

```
app/
├── shared/
│   ├── api/
│   │   └── httpClient.ts                     # Shared HTTP client (get, post, put, patch, delete) and ApiError class
│   └── components/
│       ├── Modal.tsx                         # Reusable accessible modal (closes with Esc)
│       └── StatusBadge.tsx                   # Generic status badge (status + label/variant map)
├── modules/
│   └── institutions/
│       ├── constants/
│       │   └── institutionStatus.ts          # ACTIVE / DRAFT labels and variants for StatusBadge
│       ├── types/
│       │   └── institution.types.ts          # Institution, Filters and GradingModelType types
│       ├── schemas/
│       │   └── institutionSchema.ts          # Yup validation schema
│       ├── services/
│       │   └── institutionService.ts         # Institutions REST endpoints
│       ├── components/
│       │   ├── InstitutionTable.tsx          # Directory table with actions
│       │   └── InstitutionFormModal.tsx      # Create/edit modal (Formik)
│       └── pages/
│           └── InstitutionsPage.tsx          # Main module view
└── routes/
    ├── institutions-layout.tsx               # Parent route for /instituciones (renders <Outlet />)
    ├── institutions.tsx                      # Index: institutions list
    ├── institution-programs.tsx              # Placeholder for /instituciones/:id/programas
    └── institution-grading-model.tsx         # Placeholder for /instituciones/:id/modelo
```

### Changes to existing files

* `app/routes.ts`: `instituciones` registered as a parent route inside `layout("layouts/dashboard-layout.tsx", [...])`, with children `index`, `:id/programas` and `:id/modelo`.

* `app/components/sidebar.tsx`: **Instituciones** link (`/instituciones`) in the **Administración** section. `SidebarItem` accepts `end`; this item uses `end={false}` so it stays highlighted on its subroutes.

### Shared HTTP client (`app/shared/api/httpClient.ts`)

* Centralizes the API base URL (`VITE_API_URL` or `http://localhost:3000/api`), sends credentials (`credentials: "include"`), serializes JSON and throws typed `ApiError`s.

* Network failures (no connection, server down, CORS) become an `ApiError` with status `0` and a Spanish user-facing message. `AbortError` is rethrown unchanged.

* `FormData` bodies are sent as-is, without forcing `Content-Type: application/json`.

* Exposes shortcuts for every HTTP method, reusable by other modules: `httpClient.get`, `httpClient.post`, `httpClient.put`, `httpClient.patch` and `httpClient.delete`, while still supporting the direct call `httpClient(endpoint, options)`.

## 4. Expected backend contract (NestJS)

| Method | Endpoint | Description |
| ----- | ----- | ----- |
| `GET` | `/institutions?search=&status=` | Lists IES with optional filters. |
| `GET` | `/institutions/:id` | Gets one IES. |
| `POST` | `/institutions` | Creates an IES (returns `409` if the NIT already exists). |
| `PATCH` | `/institutions/:id` | Updates an existing IES. |

**Expected `POST` and `PATCH` payload:**

```json
{
  "name": "Universidad del Atlántico",
  "nit": "890102257-3",
  "contact": "enlace@uniatlantico.edu.co",
  "gradingModelType": "WEIGHTED_CUTS"
}
```

> **Backend note:** `gradingModelType` was added as an extra requirement so the grading template is linked when the institution is created.

## 5. Technical validation

* `npm run typecheck` (`react-router typegen && tsc`) passes with **0 errors**, and `npm run build` succeeds.

* The module is available at `http://localhost:5173/instituciones` and uses the Tailwind CSS v4 semantic tokens (`bg-canvas`, `bg-surface`, `text-ink`, `border-line`, `bg-primary`, `bg-secondary`).
