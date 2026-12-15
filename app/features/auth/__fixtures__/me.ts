// Respuestas de `GET /auth/me` capturadas del backend HU-24 en local (14-12-2026),
// con identificadores de ejemplo.
export const meAdmin = {
  id: "u-admin", sesionId: "s-admin", email: "admin@bdv.test", nombre: "Admin Prueba", rol: "ADMIN",
  alcance: { tipo: "GLOBAL" },
  permisos: ["ies:configurar", "modelo:configurar", "estudiantes:gestionar", "ficha:revisar", "periodo:cierre:aprobar", "periodo:reabrir", "promocion:ejecutar", "promocion:aprobar-excepcion", "plan:aprobar", "evidencia:cargar", "reportes:ver", "exportar", "bitacora:ver"],
};

export const meOperador = {
  id: "u-op", sesionId: "s-op", email: "operador@bdv.test", nombre: "Operador Prueba", rol: "OPERADOR",
  alcance: { tipo: "IES", iesId: "ies-demo-001" },
  permisos: ["modelo:configurar", "estudiantes:gestionar", "ficha:registrar", "periodo:cierre:solicitar", "promocion:ejecutar", "plan:editar", "evidencia:cargar", "reportes:ver", "exportar"],
};

export const meEstudiante = {
  id: "u-est", sesionId: "s-est", email: "estudiante@bdv.test", nombre: "Estudiante Prueba", rol: "ESTUDIANTE",
  alcance: { tipo: "ESTUDIANTE", estudianteId: "est-demo-001", iesId: "ies-demo-001" },
  permisos: ["autorreporte:diligenciar", "plan:actividades:registrar", "evidencia:cargar", "reportes:ver"],
};

/** Forma de la rama HU-21 (`feature/administracion-y-permisos`), en inglés. */
export const meAdminIngles = {
  id: "u-admin", sessionId: "s-admin", email: "admin@bdv.test", name: "Admin Prueba", role: "ADMIN",
  scope: { type: "GLOBAL" },
  permissions: ["ies:configure", "students:manage", "audit-log:view", "users:manage"],
};

export const meSupervisorIngles = {
  id: "u-sup", sessionId: "s-sup", email: "sup@bdv.test", name: "Supervisor", role: "SUPERVISOR",
  scope: { type: "GLOBAL" },
  permissions: ["plan:approve", "reports:view", "export"],
};
