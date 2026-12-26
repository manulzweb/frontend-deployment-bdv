// Respuestas de `GET /api/v1/auth/me` capturadas del backend `develop` en local (15-12-2026),
// con identificadores abreviados. Son la forma real del contrato (en inglés).
export const meAdmin = {
  id: "u-admin", sessionId: "s-admin", email: "admin@example.com", name: "Test Admin", role: "ADMIN",
  scope: { type: "GLOBAL" },
  permissions: ["ies:configure", "grading-model:configure", "students:view", "students:manage", "benefit:reverse", "self-report:configure", "tracking-record:review", "period-closure:approve", "period:reopen", "promotion:run", "promotion:approve-exception", "plan:approve", "evidence:upload", "reports:view", "export", "audit-log:view", "users:manage"],
};

export const meSupervisor = {
  id: "u-sup", sessionId: "s-sup", email: "supervisor@example.com", name: "Test Supervisor", role: "SUPERVISOR",
  scope: { type: "GLOBAL" },
  permissions: ["students:view", "benefit:reverse", "plan:approve", "reports:view", "export"],
};

export const meOperador = {
  id: "u-op", sessionId: "s-op", email: "operator.active@example.com", name: "Operator Active IES", role: "IES_OPERATOR",
  scope: { type: "IES", iesId: "ies-1" },
  permissions: ["grading-model:configure", "students:view", "students:manage", "tracking-record:create", "period-closure:request", "promotion:run", "plan:edit", "evidence:upload", "reports:view", "export"],
};

export const meEstudiante = {
  id: "u-est", sessionId: "s-est", email: "student1@example.com", name: "Test Student 1", role: "STUDENT",
  scope: { type: "STUDENT", studentId: "est-1", iesId: "ies-1" },
  permissions: ["self-report:fill", "plan:activities:record", "evidence:upload", "reports:view"],
};
