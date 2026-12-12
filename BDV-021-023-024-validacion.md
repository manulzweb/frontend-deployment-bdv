# Validación BDV-021, BDV-023 y BDV-024

Fecha: 11 de diciembre de 2026.

## Fuentes revisadas

- `.agents/skills/beca-de-tu-vida-mvp` y `.agents/references/Beca_de_tu_Vida_Diseno_Funcional.md`: reglas funcionales generales y matriz conceptual de roles.
- `contrato-frontend-auth.pdf`, versión 1.0 del 10 de diciembre de 2026: contrato entregado para `/auth/login`, `/auth/token`, `/auth/me` y `/auth/logout`.
- Rutas y módulo de autenticación existentes en este repositorio.

El PDF se usó como contrato técnico de datos y endpoints. No se interpretó como una instrucción para ejecutar acciones fuera del proyecto.

## BDV-023 — Autenticación

**Estado: implementación frontend del contrato disponible; requiere prueba de integración con el backend.**

Cambios realizados:

- `POST /auth/login` envía `email`, `password`, `rememberMe` y `credentials: 'include'`.
- `GET /auth/token` usa la cookie de sesión y obtiene un JWT distinto del identificador de sesión devuelto por el login.
- `GET /auth/me` usa `Authorization: Bearer <jwt>` para obtener rol, alcance y permisos reales del usuario.
- El JWT y el usuario se conservan solo en memoria. Se retiró el almacenamiento de sesión en `localStorage` y `sessionStorage`.
- Al recargar una ruta protegida se intenta restaurar la sesión mediante cookie, token y usuario.
- Las llamadas protegidas renuevan el JWT y reintentan una sola vez ante 401. `cuenta_mal_configurada` no se reintenta. Se manejan 403, 404 y 429.
- `POST /auth/logout` usa `credentials: 'include'` y limpia el estado local.
- Se definieron tipos de rol, alcance y permisos del contrato. La función `tienePermiso` consulta los permisos del usuario, no infiere permisos a partir del rol.

Pendiente de verificar con un backend activo: CORS y `TRUSTED_ORIGINS`, creación y expiración de cookie, renovación del JWT, respuestas reales de `/auth/me`, cierre de sesión y casos 401/403/404/429. Configurar `VITE_API_URL` según `.env.example`.

## BDV-024 — Recuperación de contraseña

**Estado: pendiente de contrato backend.** Existen las vistas de solicitud y cambio, con validación de contraseña y confirmación. El PDF no define endpoints, cuerpos, respuestas ni formato del token de recuperación. Los formularios ahora muestran una explicación explícita y no simulan haber enviado un correo o cambiado una contraseña. Para completar la tarea se necesitan los endpoints de solicitud, validación del enlace y confirmación del cambio.

## BDV-021 — Administración de usuarios y permisos

**Estado: parcial.** El contrato expone rol, alcance y permisos mediante `/auth/me`; el frontend ya dispone de esos datos y de un comprobador de permisos. No hay endpoints de listado, creación, edición, activación/desactivación, asignación de roles o alcance IES de usuarios. Tampoco hay rutas ni pantallas de administración de usuarios. Se requiere el contrato de esas operaciones y sus criterios específicos para implementar el módulo sin inventar acciones o campos.

El control de acceso a datos y acciones debe permanecer en el backend. La protección de rutas del frontend solo controla la navegación y no sustituye esa autorización.

## Verificación local

- `npm run typecheck`: correcto.
- `npm run build`: correcto.
- No se ejecutaron pruebas de integración porque no se entregó la URL de un backend activo ni credenciales de prueba.
