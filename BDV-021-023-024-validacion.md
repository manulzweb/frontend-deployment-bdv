# Validación BDV-021, BDV-023 y BDV-024

Fecha: 14 de diciembre de 2026.

## Fuentes revisadas

- Skill `.agents/skills/beca-de-tu-vida-mvp` (sección "Roles y alcance de acceso (RBAC)").
- `.agents/references/Beca_de_tu_Vida_Diseno_Funcional.md`: 3.1 (actores), F1 (alta de operadores), 10 (modelo Usuario/Rol/Permiso), 11 (matriz de permisos), 12 (reglas transversales) y 14.2 (seguridad del MVP).
- `contrato-frontend-auth.pdf` v1.0: `/auth/login`, `/auth/token`, `/auth/me`, `/auth/logout`.
- Backend `C:\Users\elkin\bdv-backend`:
  - `feat/hu-24-recuperacion-contraseña` (rama objetivo de autenticación y recuperación).
  - `feature/administracion-y-permisos` (HU-21: módulo `/users`, commit `2e40fa8` del 14-12-2026).

## Entorno de prueba local

- Backend HU-24 en la carpeta del backend: PostgreSQL 16 en Docker (`docker compose up -d db`), migraciones con `prisma migrate deploy` y API con `node --env-file=.env dist/main` en `http://localhost:3002`.
- Usuarios de prueba creados en la base local: `admin@bdv.test`, `operador@bdv.test` (IES `ies-demo-001`) y `estudiante@bdv.test`. La contraseña está en `SEED_PASSWORD` del `.env` del backend, que git ignora.
- Backend HU-21 levantado temporalmente con `docker compose up --build` (API, PostgreSQL y Redis), `prisma migrate deploy` y `prisma/seed.ts`. Después se volvió a dejar la carpeta en HU-24.
- Frontend: `.env` con `VITE_API_URL=http://localhost:3002`, `npm run dev` en `http://localhost:5173`.

## BDV-023 — Autenticación

**Estado: cumple.** Verificado con el backend HU-24 activo, con curl y en el navegador.

| Requisito | Resultado |
|---|---|
| Login con correo y contraseña (`POST /auth/login`) | 200 y cookie `better-auth.session_token` `HttpOnly; SameSite=Lax`. Credenciales malas → 401 con mensaje genérico. |
| JWT separado de la sesión (`GET /auth/token`) | JWT de 405 caracteres, guardado solo en memoria. |
| Rol, alcance y permisos leídos de la BD (`GET /auth/me`) | Correcto para ADMIN (GLOBAL), OPERADOR (IES) y ESTUDIANTE (ESTUDIANTE). |
| CORS para el frontend | Preflight 204 con `Access-Control-Allow-Origin: http://localhost:5173` y credenciales. |
| Restaurar sesión al recargar | Una ruta protegida recargada restaura la sesión desde la cookie. |
| Volver a la ruta pedida tras el login | `/usuarios` → login → `/usuarios`. Solo se aceptan rutas internas. |
| Logout (`POST /auth/logout`) | 200; luego `/auth/token` → 401 y el JWT anterior → 401 en `/auth/me`. El botón del menú ahora cierra la sesión; antes solo navegaba a `/login`. |
| Renovación ante 401, sin reintento para `cuenta_mal_configurada`; 403, 404 y 429 | Cubierto por tests. |

Cambios de esta iteración:

- Todas las rutas del panel (`/app`, `/estudiantes`, `/instituciones/*`, `/usuarios`) están ahora dentro del layout protegido. Antes `/estudiantes` e `/instituciones` se abrían sin sesión.
- `httpClient` envía el JWT a la API configurada y nunca a otro origen.
- `/login` era una maqueta sin autenticación; ahora redirige al login real (`/`).
- Compatibilidad con HU-21: si `GET /auth/token` responde 404 se usa `POST /auth/refresh`, y `/auth/me` en inglés se normaliza (ver "Contratos").

## BDV-024 — Recuperación de contraseña

**Estado: cumple en el frontend.** Verificado de punta a punta con HU-24. Hay un hallazgo de seguridad en el backend.

| Requisito | Resultado |
|---|---|
| Respuesta genérica (sin enumeración) | Correo existente y no existente → mismo 200 y mismo mensaje. Correo mal formado → 400. |
| Enlace de un solo uso, 15 minutos | Token en `verification` con vigencia de 900 s. Reutilizarlo → 400 "inválido, ya fue utilizado o ha expirado". |
| Enlace del correo → pantalla del frontend | `/api/auth/reset-password/{token}` → 302 a `/reset-password?token=…`. Token inválido → `?error=INVALID_TOKEN`, y la vista pide un enlace nuevo. |
| Política de contraseña | La validan el frontend (Zod) y el backend; los errores en arreglo de Nest se muestran unidos. |
| Cambio efectivo | La contraseña anterior → 401 y la nueva → 200. El login muestra "Tu contraseña se cambió correctamente". |
| Auditoría | Se registra `UPDATE` en `audit_logs`. |

Hallazgos del backend (fuera de este repositorio):

1. **Las sesiones abiertas no se revocan al cambiar la contraseña.** Una sesión iniciada antes del cambio sigue obteniendo JWT (`/auth/token` → 200). Si la cuenta estaba comprometida, quien la tenía conserva el acceso. Ninguna de las dos ramas configura `revokeSessionsOnPasswordReset: true` en Better Auth.
2. El registro de auditoría del cambio guarda `user_role = 'USER'` en vez del rol real.
3. Sin `SMTP_HOST`, en desarrollo el correo se construye pero no se envía (`jsonTransport`). La prueba se hizo leyendo el token en la base de datos local.

## BDV-021 — Administración de usuarios y permisos

**Estado: frontend implementado y verificado contra HU-21.** Con el backend HU-24 la pantalla de usuarios no aparece, porque ese backend no otorga `users:manage`.

RBAC del frontend (`app/features/auth/rbac.ts`):

- Los permisos salen siempre de `/auth/me`; nunca se deducen del rol. Lo que no se reconoce se descarta (se niega por defecto).
- Reglas por ruta: `/usuarios` → `usuarios:gestionar`; `/instituciones` → `ies:configurar` o `modelo:configurar`; `/estudiantes` → `estudiantes:gestionar`; `/app` → cualquier sesión. Una ruta del panel sin regla se niega.
- El menú se filtra por permisos y la sección "Administración" se oculta si no queda ninguna opción.
- Alcance (regla 12): Instituciones muestra el directorio a quien tiene `ies:configurar` y solo "Mi institución" al operador (`alcance.iesId`).
- La cabecera muestra el nombre y el rol reales, y `/app` muestra "Mi acceso" (rol, alcance y permisos).

Verificado en el navegador:

| Usuario | Menú | `/usuarios` |
|---|---|---|
| Operador (HU-24) | Inicio, Entrevistas, Estudiantes, Seguimiento, Plan, Reportes; Administración → Instituciones | "Acceso no autorizado" |
| Estudiante (HU-24) | Inicio, Plan de condonación, Reportes | Oculto |
| Admin (HU-21) | Todo, más Usuarios, Bitácora y Configuración | Lista, crea, edita y desactiva |

Módulo de usuarios (`app/modules/users`), según el contrato `/api/v1/users` de HU-21:

- Lista paginada con búsqueda y filtros por rol y estado.
- Crear: correo, nombre, rol asignable (Admin, Supervisor u Operador IES) e IES obligatoria para el operador. El backend envía un enlace para que el usuario defina su contraseña.
- Editar nombre, rol o IES con motivo obligatorio (≥ 5 caracteres). Solo se envían los campos que cambiaron.
- Activar o desactivar con motivo; desactivar cierra las sesiones del usuario.
- No se ofrece desactivar ni cambiar el rol de la propia cuenta. Las cuentas de estudiante se muestran como "Se gestiona con su beneficiario".
- Verificado: crear, editar y desactivar quedan en `audit_logs` con su motivo (`CREATE`, `UPDATE`, `STATUS_CHANGE`). Un supervisor recibe 403 en `/api/v1/users` y una escritura sin token CSRF recibe 403 `INVALID_CSRF_TOKEN`. El frontend obtiene ese token en `/api/csrf-token`.

Contra el documento funcional:

| Requisito | Estado |
|---|---|
| F1.2: el Admin crea operadores y los vincula a su IES | Cumple con HU-21 (un `iesId` por operador). **Por confirmar:** "vincula a la IES (uno o varios)" podría significar un operador con varias IES; el backend solo admite una. |
| 3.1: roles Admin, Supervisor, Operador y Estudiante | El frontend reconoce los cuatro. HU-24 no tiene Supervisor; HU-21 sí. |
| 3.1: rol Consulta/Auditor (opcional) | No existe en ningún backend; no se implementó. |
| 11: matriz de permisos | El frontend refleja lo que envía el backend; la matriz de HU-21 coincide con la sección 11. |
| 12: operadores solo su IES, estudiantes solo sus datos | Lo aplica el backend (404 fuera de alcance); el frontend solo limita la navegación. |
| 14.2: bitácora de cambios críticos | Cumple para usuarios (HU-21) y cambio de contraseña (HU-24). |

## Contratos: HU-24 frente a HU-21

Las dos ramas no son compatibles entre sí:

| | HU-24 | HU-21 |
|---|---|---|
| Renovar JWT | `GET /auth/token` | `POST /auth/refresh` |
| `/auth/me` | `rol`, `alcance`, `permisos` (español) | `role`, `scope`, `permissions` (inglés) |
| Roles | ADMIN, OPERADOR, ESTUDIANTE | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT |
| Usuarios | — | `/api/v1/users` + CSRF |

El frontend admite ambas. `app/features/auth/schemas.ts` valida las dos formas con Zod y las convierte a un único modelo interno. Cuando el backend unifique el contrato, basta con borrar la forma que sobre.

## Tests (Zod + Vitest)

`npm test` ejecuta 78 tests en 4 archivos:

- `features/auth/schemas.test.ts`: contrato de `/auth/me` con respuestas reales capturadas, normalización HU-21, rechazo de roles desconocidos y de rol/alcance incoherentes, errores de Nest, política de contraseña y formularios.
- `features/auth/rbac.test.ts`: matriz ruta × rol, menú por rol, alcance por IES y Supervisor.
- `features/auth/auth.test.ts`: login, renovación, 401/403/429, `cuenta_mal_configurada`, respaldo `/auth/refresh`, CSRF, que el JWT no salga a otro origen, restaurar sesión, logout y recuperación.
- `modules/users/schemas/userSchemas.test.ts`: respuestas de `/users`, reglas rol↔IES, motivo obligatorio y envío solo de cambios.

`npm run typecheck` y `npm run build` pasan.

## Pendiente

- Elegir un solo contrato de autenticación en el backend (HU-24 o HU-21) y fusionar las ramas.
- Backend: revocar sesiones al cambiar la contraseña y guardar el rol real en la auditoría.
- Confirmar si un operador puede tener varias IES (F1.2).
- Acceso por código OTP: hay vista, pero no hay endpoints en ninguna rama.
- Selector de IES en el formulario de usuario: hoy se escribe el identificador, porque `/institutions` del frontend no coincide con `/ies` del backend.
