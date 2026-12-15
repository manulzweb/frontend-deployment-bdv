# Validación BDV-021, BDV-023 y BDV-024

Fecha: 15 de diciembre de 2026.

## Fuentes revisadas

- Skill `.agents/skills/beca-de-tu-vida-mvp` (sección "Roles y alcance de acceso (RBAC)").
- `.agents/references/Beca_de_tu_Vida_Diseno_Funcional.md`: 3.1 (actores), F1 (alta de operadores), 10 (modelo Usuario/Rol/Permiso), 11 (matriz de permisos), 12 (reglas transversales) y 14.2 (seguridad del MVP).
- Backend `C:\Users\elkin\bdv-backend`, rama `develop` (`22a5646`, 14-12-2026). Ya integra HU-21 (usuarios), HU-23 (autenticación) y HU-24 (recuperación), y sirve todo bajo `/api/v1`. La rama `feat/hu-24-recuperacion-contraseña` ya no existe en el remoto.
- Historial del frontend: el primer commit de esta tarea (`c6af3f5`, 11-12-2026) partió de `a2421b3` (configuración inicial), no de `develop`. Por eso el trabajo quedó encima de los commits del viernes y chocó con los del fin de semana (periodos, beneficiarios y alineación con el backend). Esta iteración rehace el trabajo sobre `develop` actual.

## Entorno de prueba local

- Backend `develop` con `docker compose up -d --build` (API, PostgreSQL 16 y Redis). El arranque aplica las migraciones y siembra datos ficticios: `admin@example.com`, `supervisor@example.com`, `operator.active@example.com`, `student1@example.com`, entre otros. La contraseña es `SEED_PASSWORD` del `.env` del backend, que git ignora.
- `.env` del backend: `TRUSTED_ORIGINS` y `CORS_ORIGINS` incluyen `http://localhost:5173` (Vite) y `http://localhost:3000` (Docker del frontend).
- Frontend en desarrollo: `npm run dev` en `http://localhost:5173`.
- Frontend en Docker: `docker compose up -d --build` en `http://localhost:3000`.

## Estructura de rutas (la de `develop`)

| Ruta | Página | Acceso |
|---|---|---|
| `/login` | Login | Público |
| `/forgot-password`, `/reset-password`, `/request-otp`, `/help` | Recuperación y ayuda | Público |
| `/` | Inicio del panel | Cualquier sesión |
| `/estudiantes`, `/beneficiarios`, `/beneficiarios/cargar-excel` | Estudiantes | `estudiantes:gestionar` |
| `/instituciones/*` | IES | `ies:configurar` o `modelo:configurar` |
| `/periods` | Periodos | `ies:configurar` o algún permiso de periodo |
| `/usuarios` | Usuarios | `usuarios:gestionar` |

Se corrigió que nuestro trabajo había movido el login a `/` y el Inicio a `/app`, al revés de `develop`. También que `auth.css` cambiaba la fuente de toda la app a Arial y que el merge del viernes había quitado la fuente Inter de `root.tsx`.

## BDV-023 — Autenticación

**Estado: cumple.** Verificado contra el backend `develop`, con curl y en el navegador (Vite y Docker).

| Requisito | Resultado |
|---|---|
| Login (`POST /api/v1/auth/login`) | 200 con cookie de sesión. Credenciales malas → 401 "Correo o contraseña incorrectos". Cuenta inactiva (`ACCOUNT_INACTIVE`) → mensaje propio. |
| JWT (`POST /api/v1/auth/refresh`) | Se guarda solo en memoria. Varias llamadas simultáneas comparten una sola renovación. |
| Rol, alcance y permisos (`GET /api/v1/auth/me`) | Correcto para ADMIN, SUPERVISOR, IES_OPERATOR y STUDENT. Zod normaliza la respuesta y descarta permisos desconocidos. |
| CORS | Preflight 204 desde `:5173` y `:3000`. |
| Restaurar sesión al recargar | Funciona en Vite y en Docker. |
| Volver a la ruta pedida | Solo si el usuario que entra tiene permiso para esa ruta; si no, va al Inicio. |
| Logout (`POST /api/v1/auth/logout`) | Limpia la sesión y lleva a `/login`. |
| 401, 403, 429, `misconfigured_account` | Cubierto por tests. |

Correcciones de esta iteración:

- Rutas de auth bajo `/api/v1/auth/*` y CSRF en `/api/v1/csrf-token`. Se quitaron `GET /auth/token` y la forma en español de `/auth/me`, que ya no existen.
- Un solo cliente de sesión: `httpClient` (módulos de compañeros) y el módulo de usuarios usan `fetchAutenticado`, que agrega el JWT, renueva una vez ante 401 y envía `X-CSRF-Token` en escrituras.
- `VITE_API_URL` acepta la raíz del backend o `…/api/v1`; sin valor, `npm run dev` usa el proxy de Vite.
- Docker del frontend: el build no recibía `VITE_API_URL` (`.dockerignore` excluye `.env`), así que el login llamaba a `:3000/auth/login` y recibía 404. Ahora es un argumento de build (por defecto `http://localhost:3002`).
- Bucle infinito al cerrar sesión: `<Navigate state={{ from }}>` creaba un objeto nuevo en cada render y volvía a navegar mientras la navegación seguía pendiente. Se reemplazó por un efecto que navega una sola vez.

## BDV-024 — Recuperación de contraseña

**Estado: cumple en el frontend.** El backend `develop` conserva el mismo módulo que se verificó de punta a punta el 14-12-2026.

| Requisito | Resultado |
|---|---|
| Respuesta genérica (sin enumeración) | `POST /api/v1/auth/forgot-password` responde lo mismo exista o no el correo. |
| Enlace de un solo uso, 15 minutos | El backend redirige a `FRONTEND_URL/reset-password?token=…`. |
| Política de contraseña | Zod aplica la misma regla que el backend (8+ caracteres, mayúscula, minúscula, número y símbolo), con un mensaje por regla. |
| Enlace inválido o usado | El backend responde 400 en inglés; el frontend muestra "El enlace de recuperación no es válido, ya se usó o venció. Solicita uno nuevo." Verificado en el navegador. |
| Auditoría | El backend registra el cambio con el rol real (antes guardaba `USER`). |

No se probó el envío real del correo: el `.env` del backend usa un SMTP real y los usuarios sembrados tienen correos `@example.com`.

Hallazgo del backend (fuera de este repositorio): **las sesiones abiertas no se revocan al cambiar la contraseña**. `develop` sigue sin configurar `revokeSessionsOnPasswordReset: true` en Better Auth.

## BDV-021 — Administración de usuarios y permisos

**Estado: cumple.** Verificado contra el backend `develop`.

RBAC del frontend (`app/features/auth/rbac.ts`):

- Los permisos salen siempre de `/auth/me`, nunca del rol. Lo que no se reconoce se niega.
- Cada ruta del panel tiene una regla y una ruta sin regla se niega. El Inicio (`/`) se compara exacto para no abrir todo el panel.
- El menú se filtra por permisos; "Administración" se oculta si queda vacía.
- Alcance (regla 12): Instituciones muestra "Mi institución" al operador.

Menú verificado en el navegador:

| Usuario | Navegación | Administración | `/usuarios` |
|---|---|---|---|
| Admin | Las 8 opciones | Instituciones, Periodos, Usuarios, Bitácora, Configuración | Lista y gestiona |
| Operador IES | Inicio, Entrevistas, Admisiones, Estudiantes, Beneficiarios, Seguimiento, Plan, Reportes | Instituciones, Periodos | "Acceso no autorizado" |
| Supervisor | Inicio, Plan de condonación, Reportes | — | Oculto |
| Estudiante | Inicio, Plan de condonación, Reportes | — | Oculto (cubierto por tests) |

Módulo de usuarios (`app/modules/users`, contrato `/api/v1/users`):

- Lista paginada (`{data, meta}`) con búsqueda y filtros por rol y estado. La columna IES muestra el nombre, no el identificador.
- Crear: correo, nombre, rol asignable e IES obligatoria para el operador, elegida en un selector que lee `GET /api/v1/ies`. Las IES no activas aparecen deshabilitadas.
- Editar nombre, rol o IES con motivo (≥ 5 caracteres); solo se envían los campos que cambiaron.
- Activar o desactivar con `PATCH /api/v1/users/:id/status` y motivo. Verificado: desactivar y reactivar un operador quedan en `audit_logs` como `STATUS_CHANGE` con su motivo.
- Los errores de validación de Zod se muestran por campo (verificado: correo inválido, nombre vacío, operador sin IES).
- No se probó crear un usuario en el navegador, porque el backend enviaría el correo de invitación por el SMTP real.

Contra el documento funcional:

| Requisito | Estado |
|---|---|
| F1.2: el Admin crea operadores y los vincula a su IES | Cumple (un `iesId` por operador). **Por confirmar:** si "uno o varios" significa un operador con varias IES, el backend no lo admite. |
| 3.1: roles Admin, Supervisor, Operador y Estudiante | Cumple. |
| 3.1: rol Consulta/Auditor (opcional) | No existe en el backend; no se implementó. |
| 11: matriz de permisos | El frontend refleja lo que envía el backend (`PERMISSIONS_BY_ROLE`), que coincide con la sección 11. |
| 12: operadores solo su IES, estudiantes solo sus datos | Lo aplica el backend; el frontend solo limita la navegación. |
| 14.2: bitácora de cambios críticos | Cumple para usuarios y cambio de contraseña. |

## Tests (Zod + Vitest)

`npm test` ejecuta Vitest: 111 tests en 8 archivos. `npm run typecheck` y `npm run build` pasan.

- `features/auth/schemas.test.ts`: contrato de `/auth/me` con respuestas reales capturadas de `develop`, rechazo de roles desconocidos y de rol/alcance incoherentes (con su mensaje), códigos de error del backend y mensajes de cada regla de contraseña y de los formularios.
- `features/auth/rbac.test.ts`: matriz ruta × rol para los cuatro roles, menú por rol y alcance por IES.
- `features/auth/auth.test.ts`: rutas `/api/v1`, login, renovación (una sola para llamadas simultáneas), 401/403/429, cuenta mal configurada e inactiva, CSRF (envío y reintento), que el JWT no salga a otro origen, restaurar sesión, logout, recuperación y `VITE_API_URL`.
- `modules/users/schemas/userSchemas.test.ts`: respuestas de `/users`, reglas rol↔IES, motivo obligatorio y envío solo de cambios.
- `modules/users/services/userService.test.ts`: rutas y métodos (`PATCH /users/:id/status`), filtros, rechazo de respuestas fuera de contrato y lista de IES.

`import.meta.env` solo se lee en `app/shared/config/env.ts`; las pruebas cambian `VITE_API_URL` con `vi.stubEnv` (ver `vitest.config.ts`).

## Fuera de estas tareas (encontrado al probar)

- **Listas paginadas, corregido:** desde el 14-12-2026 por la noche, el backend responde toda lista como `{data, meta}`. Instituciones (US-001), Periodos (US-005) y Beneficiarios y Estudiantes (US-006) esperaban el formato anterior y fallaban con `e.map is not a function` o `Cannot read properties of undefined (reading 'total')`. `app/shared/api/pagination.ts` valida las páginas con Zod y las recorre; los servicios devuelven lo mismo que antes, así que las páginas no cambian. Verificado como admin en `:3000`: `/`, `/instituciones` (con programas y modelo), `/periods`, `/usuarios`, `/estudiantes`, `/beneficiarios` (con paginación) y `/beneficiarios/cargar-excel`.

## Pendiente

- Backend: revocar sesiones al cambiar la contraseña.
- Confirmar si un operador puede tener varias IES (F1.2).
- Acceso por código OTP: hay vista, pero el backend no tiene endpoints.
- Probar la creación de usuarios y el correo de recuperación con un SMTP de pruebas (por ejemplo Mailpit) en lugar del real.
