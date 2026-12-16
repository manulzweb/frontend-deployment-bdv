# HU-02: Academic Programs Administration

* **Branch:** `feat/hu-02-programas-academicos`
* **Module:** `app/modules/programs/`
* **Route:** `/instituciones/:id/programas` (child of `routes/institutions-layout.tsx`)
* **Functional reference:** Flow F1 step 1 (*IES and programs setup*), data model (section 10: `Programa: id, ies_id, nombre, duración, jornada`) and permission matrix (section 11) of the functional design v1.0.
* **Backend reference:** `bdv-backend/docs/hu-02-programas-academicos.md` (`develop`).

## 1. Goal

Let the Secretaría manage the academic programs offered by each IES (name, duration in semesters and schedule), so beneficiaries can later be linked to an active program. Programs are never deleted: they are deactivated, and every change goes to the audit log with a reason.

## 2. Implemented features

### Programs page (`ProgramsPage`)

* Reached from the **Ver programas** shortcut of each row in the institutions table.
* Breadcrumb `Instituciones › <IES name> › Programas`. The IES name comes from `GET /ies/:id`; if that fails it falls back to the name embedded in each program.
* If the IES does not exist or is outside the user's scope (`404`), shows "Institución no encontrada" with a link back to the list.
* Success and error messages after each action (`role="status"` / `role="alert"`).

### Summary cards (`ProgramStatsCards`)

* **Total programas**, **Activos**, **Inactivos** and **Beneficiarios vinculados** of the IES, from `GET /program-stats?iesId=`.
* Show "—" while loading or if the request fails; the list reports the error.

### Filters (`ProgramFilters`)

* **Buscar programa** (name, 350 ms debounce), **Jornada** and **Estado** (`Activo` / `Inactivo`).
* Filtering is done by the backend (`search`, `schedule`, `active` query params); changing a filter goes back to page 1.

### Programs table (`ProgramTable`)

* Columns: **Programa**, **Duración**, **Jornada**, **Beneficiarios**, **Estado** (`StatusBadge`) and **Acciones**.
* Paginated by the backend, 10 per page (`PROGRAMS_PAGE_SIZE`). If a page ends up empty (e.g. after deactivating its last row with a filter on), it moves back to the last page.
* The **Acciones** column (edit, activate/deactivate) and the **Nuevo programa** button only show to users with the `ies:configurar` permission. The backend enforces it too (`ies:configure`, ADMIN).

### Create and edit form (`ProgramFormModal`)

* **Formik** + **Yup** (`schemas/programSchema.ts`), limits taken from the backend schema:
  * **Nombre**: required, max 200 characters.
  * **Duración (semestres)**: required integer from 1 to 20.
  * **Jornada**: `DAY` / `NIGHT` / `MIXED` / `VIRTUAL` → Diurna / Nocturna / Mixta / Virtual.
  * **Motivo** (edit only): optional, max 500 characters; goes to the audit log.
* The IES cannot be changed when editing (the backend rejects it).
* Server errors: `409` → "Ya existe un programa con este nombre y jornada en la institución" on the name field; `404` and `403` → form-level messages in Spanish.

### Activate / deactivate (`ProgramStatusModal`)

* `PATCH /programs/:id/status` with `{ active, reason }`.
* The **reason is required** in the frontend (the backend accepts it as optional), following the traceability principle: every sensitive change carries a reason.
* `409` (already in that status), `404` and `403` mapped to Spanish messages.

### Shared program catalog

* `programService` is the single source of the `Program` type and the `/programs` calls. The beneficiaries module (`beneficiaryService.programs`, `BeneficiaryForm`, `StudentDetailDrawer`) and the dashboard (`programStatsService`) now reuse it instead of keeping their own copies.
* The beneficiary form only offers the **active** programs of the selected IES.

## 3. Backend contract consumed

All under `/api/v1`, all paginated lists return `{ data, meta }` (max 100 per page).

| Method | Endpoint | Used for |
| --- | --- | --- |
| `GET` | `/programs?iesId=&search=&schedule=&active=&page=&limit=` | Table, filters and pagination; `listAll` walks every page for selectors. |
| `GET` | `/programs/:id` | Program name in the student detail and the follow-up form. |
| `GET` | `/program-stats?iesId=` | Summary cards (and global totals on the dashboard). |
| `POST` | `/programs` | Create (`iesId`, `name`, `durationSemesters`, `schedule`). Created as active. |
| `PATCH` | `/programs/:id` | Edit name, duration or schedule; optional `reason`. |
| `PATCH` | `/programs/:id/status` | Activate or deactivate with `{ active, reason }`. |

Responses of `GET /programs` are validated with Zod (`programSchema` in `programService.ts`).

## 4. File structure

```
app/modules/programs/
├── components/
│   ├── formStyles.ts            # Shared classes of the program modals
│   ├── ProgramFilters.tsx       # Search, schedule and status filters
│   ├── ProgramFormModal.tsx     # Create/edit modal (Formik)
│   ├── ProgramStatsCards.tsx    # Summary cards
│   ├── ProgramStatusModal.tsx   # Activate/deactivate with reason (Formik)
│   └── ProgramTable.tsx         # Paginated table with actions
├── constants/programs.ts        # Schedule labels, status badges, page size, empty filters
├── pages/ProgramsPage.tsx       # Main view of /instituciones/:id/programas
├── schemas/programSchema.ts     # Yup schemas (form and status change)
├── services/
│   ├── programService.ts        # /programs and /program-stats calls
│   └── programService.test.ts   # Vitest
└── types/program.types.ts       # Program, filters, payloads, stats
```

### Changes to existing files

* `app/routes/institution-programs.tsx`: renders `ProgramsPage` (no longer a placeholder), keyed by the IES id.
* `app/shared/components/Modal.tsx`: `tone="brand"` (navy header with green line).
* `app/shared/components/StatusBadge.tsx`: optional `withDot` (colored dot before the label) and no line wrapping.
* `app/modules/students/services/beneficiaryService.ts`, `BeneficiaryForm.tsx`, `BeneficiariesPage.tsx` and `app/modules/dashboard/programStatsService.ts`: use the programs module type and service.

## 5. Tests

`npm test` — `programService.test.ts` covers listing with filters as query params, one page with the page size, create with a JSON body, update and status change, and the stats of one IES. `studentService.test.ts` was updated for the shared paginated program catalog.

## 6. Also on this branch: individual follow-up (not part of HU-02)

Committed under `[US-002]` on this branch, but it belongs to the follow-up flow (F4) and has no backend support yet:

* Module `app/modules/follow-ups/`: "Nuevo seguimiento individual" modal built with **Formik** + **Yup**, with tabs Académico, Bienestar, Proyecto de vida and Resumen, a blurred backdrop and a fixed height.
* Opened from the **Acciones** column of the beneficiaries table, which also gets an **Último seguimiento** column (`LastFollowUp`, red with a clock from 12 days).
* Consumes from the backend: periods (`GET /academic-periods`), the grading model in force for the student (`GET /ies/:iesId/grading-model-assignments` + `GET /grading-model-versions/:id`: scale, cutoffs, weights, thresholds) and the program name.
* **Not backed by the backend yet:** saving and drafts (`followUpService.create` / `saveDraft` throw a "not available" message), the last follow-up date (always "Sin registro"), whether a cutoff is already registered, the risk calculation (a client-side preview using the model thresholds; `riskRules` are not used) and the wellbeing / life-project indicators (fixed in `constants/followUp.ts`).
* `Modal.tsx` gained `blurBackdrop`, size `4xl` and `bodyClassName`.

## 7. Pending

* The follow-up endpoints (create, draft, list per beneficiary) must exist in the backend before the follow-up form can save.
* The grading model screen (`/instituciones/:id/modelo`, HU-03) is still a placeholder; per-program model adjustments (F1 step 8) belong there.
