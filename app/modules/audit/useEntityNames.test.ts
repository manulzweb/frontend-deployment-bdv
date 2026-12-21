import { expect, it } from "vitest";
import { studentTypeLabel } from "~/modules/students/constants/status";
import type { StudentStatus } from "~/modules/students/types/student.types";
import { entityLabel, type AuditEntry } from "./auditService";
import { authorKey, authorLookup, describeUnnamed, entityType, nameLookup } from "./useEntityNames";

const entry = (data: Partial<AuditEntry>): AuditEntry => ({
  id: "a-1", userId: "u-1", userRole: "ADMIN", entity: "ies", entityId: "e-1", createdAt: "2026-12-18T14:00:00Z",
  action: "UPDATE", iesId: null, studentId: null, reason: null, sourceIp: null, oldValue: null, newValue: null, ...data,
});
const nameOf = () => "Uninorte";

it.each([
  ["beneficiary", "Estudiante"], ["User", "Usuario"], ["ies", "Institución"], ["program", "Programa"],
  ["academic_periods", "Periodo académico"], ["period_ies_configs", "Periodo por institución"],
  ["grading_models", "Modelo de calificación"], ["grading_model_versions", "Versión de modelo"],
  ["ies_grading_models", "Asignación de modelo"], ["tracking_records", "Seguimiento académico"],
  ["cutoff_grades", "Nota"], ["english_records", "Registro de inglés"],
  ["self_reports", "Autorreporte"], ["self_report_forms", "Formulario de autorreporte"],
  ["condonation_plans", "Plan de condonación"], ["CondonationPlan", "Plan de condonación"],
])("muestra el tipo de entidad %s en español", (entity, label) => {
  expect(entityLabel(entity)).toBe(label);
});

it("nombra los registros de un estudiante con su nombre", () => {
  const grade = nameLookup(entry({ entity: "cutoff_grades", studentId: "s-1" }), nameOf);
  expect(grade?.key).toBe("student:s-1");
  expect(grade?.format?.("Andrés Jiménez")).toBe("Nota de Andrés Jiménez");
  const student = nameLookup(entry({ entity: "beneficiary", entityId: "s-1" }), nameOf);
  expect(student?.key).toBe("student:s-1");
  expect(student?.format).toBeUndefined();
});

it("un estudiante activo es beneficiario; con otro estado, estudiante", () => {
  const student = entry({ entity: "beneficiary", entityId: "s-1" });
  const typeWith = (status: StudentStatus) =>
    entityType(student, new Map([["student:s-1", { name: "Andrés Jiménez", type: studentTypeLabel(status) }]]));
  expect(typeWith("ACTIVE")).toBe("Beneficiario");
  for (const status of ["DEFERRED", "SUSPENDED", "BENEFIT_LOST", "WITHDRAWN", "GRADUATED", "CONDONED"] as const) {
    expect(typeWith(status)).toBe("Estudiante");
  }
  expect(entityType(student, new Map())).toBe("Cargando…");
  expect(entityType(student, new Map([["student:s-1", null]]))).toBe("Estudiante");
  expect(entityType(entry({ entity: "cutoff_grades", studentId: "s-1" }), new Map())).toBe("Nota");
});

it("nombra periodos y asignaciones con su institución", () => {
  const period = nameLookup(entry({ entity: "period_ies_configs", iesId: "i-1", newValue: { periodId: "p-1" } }), nameOf);
  expect(period?.key).toBe("period:p-1");
  expect(period?.format?.("2026-2")).toBe("Periodo 2026-2 · Uninorte");
  const assignment = nameLookup(entry({ entity: "ies_grading_models", iesId: "i-1", newValue: { versionId: "v-1" } }), nameOf);
  expect(assignment?.key).toBe("grading-version:v-1");
  expect(assignment?.format?.("3 cortes (versión 1)")).toBe("3 cortes (versión 1) · Uninorte");
});

it("describe las entidades sin nombre y nunca muestra el id", () => {
  expect(describeUnnamed(entry({ entity: "self_report_forms", newValue: { version: 2 } }))).toBe("Autorreporte (versión 2)");
  expect(describeUnnamed(entry({ entity: "self_reports", action: "REPORT_EXPORT" }))).toBe("Reporte de autorreportes");
  expect(describeUnnamed(entry({ entity: "otra_cosa" }))).toBe("Nombre no disponible");
});

it("busca el nombre del autor salvo en los registros del sistema y del usuario de la sesión", () => {
  expect(authorLookup(entry({ userId: "u-2" }), "u-1")?.key).toBe(authorKey("u-2"));
  expect(authorLookup(entry({ userId: "u-1" }), "u-1")).toBeNull();
  expect(authorLookup(entry({ userId: "system" }), "u-1")).toBeNull();
});
