import { expect, it } from "vitest";
import { auditChanges } from "./auditChanges";
import type { AuditEntry } from "./auditService";

const entry = (data: Partial<AuditEntry>): AuditEntry => ({
  id: "a-1", userId: "u-1", userRole: "ADMIN", entity: "beneficiary", entityId: "s-1", createdAt: "2026-12-18T16:07:00Z",
  action: "UPDATE", iesId: null, studentId: null, reason: null, sourceIp: null, oldValue: null, newValue: null, ...data,
});
const nameOf = () => "Uninorte";
const summary = (data: Partial<AuditEntry>) => auditChanges(entry(data), nameOf).map(({ label, before, after }) => [label, before, after]);

it("muestra solo los campos que cambiaron, sin los técnicos", () => {
  expect(summary({
    oldValue: { fullName: "Andrés Mendoza", phone: "300", updatedAt: "2026-12-17T10:00:00Z" },
    newValue: { fullName: "Valery Sabila", phone: "300", updatedAt: "2026-12-18T10:00:00Z" },
  })).toEqual([["Nombre completo", "Andrés Mendoza", "Valery Sabila"]]);
});

it("traduce estados y no corre el día de las fechas", () => {
  expect(summary({ oldValue: { status: "ACTIVE" }, newValue: { status: "WITHDRAWN", effectiveDate: "2026-12-18T00:00:00.000Z" } }))
    .toEqual([["Estado", "Activo", "Perdió el beneficio"], ["Fecha efectiva", null, expect.stringMatching(/^18/)]]);
});

it("un usuario se compara solo con lo que se envió", () => {
  expect(summary({
    entity: "User",
    oldValue: { id: "u-2", name: "Ana", role: "SUPERVISOR", status: "ACTIVE", emailVerified: true },
    newValue: { body: { role: "ADMIN", reason: "Cambio de cargo" }, result: { id: "u-2", name: "Ana", role: "ADMIN", status: "ACTIVE" } },
  })).toEqual([["Rol", "Supervisor", "Administrador"]]);
});

it("una creación muestra los valores nuevos y nunca un identificador", () => {
  expect(summary({
    action: "CREATE",
    newValue: { id: "s-1", fullName: "Valery Sabila", iesId: "i-1", programId: "3f2b8c1e-1a2b-4c3d-8e4f-5a6b7c8d9e0f", phone: null },
  })).toEqual([
    ["Nombre completo", null, "Valery Sabila"],
    ["Institución", null, "Uninorte"],
    ["Programa", null, "Identificador registrado"],
  ]);
});

it("una plantilla nueva se muestra campo por campo, en español y sin datos crudos", () => {
  const changes = summary({
    entity: "grading_models", action: "CREATE",
    newValue: {
      model: { id: "m-1", code: "X-1", name: "Modelo propio", active: true, modelType: "CUTOFFS", createdAt: "2026-12-18T14:10:09.253Z" },
      version: {
        id: "v-1", version: 1, status: "DRAFT", scaleMax: 5, riskThreshold: null,
        components: [{ id: "c-1", name: "Parcial", weightPct: 30, required: true, position: 1 }, { id: "c-2", name: "Final", weightPct: 70, required: true, position: 2 }],
        promotionRules: [{ id: "r-1", indicator: "finalGrade", operator: ">=", value: 3, blocking: true }], riskRules: [],
      },
    },
  });
  expect(changes).toEqual([
    ["Modelo · Código", null, "X-1"],
    ["Modelo · Nombre", null, "Modelo propio"],
    ["Modelo · Activo", null, "Sí"],
    ["Modelo · Tipo de modelo", null, "Por cortes"],
    ["Versión · Número de versión", null, "1"],
    ["Versión · Estado", null, "Borrador"],
    ["Versión · Escala máxima", null, "5"],
    ["Versión · Componentes", null, "Parcial · Peso (%): 30 · Obligatorio: Sí\nFinal · Peso (%): 70 · Obligatorio: Sí"],
    ["Versión · Reglas de promoción", null, "Nota final del periodo mayor o igual a 3 · Bloqueante: Sí"],
  ]);
});

it("de un registro anidado solo muestra lo que cambió", () => {
  expect(summary({
    entity: "ies",
    oldValue: { contactInfo: { email: "a@ies.edu.co", phone: "300" } },
    newValue: { contactInfo: { email: "b@ies.edu.co", phone: "300" } },
  })).toEqual([["Contacto · Correo", "a@ies.edu.co", "b@ies.edu.co"]]);
});

it("traduce los campos de un plan de condonación", () => {
  expect(summary({
    entity: "condonation_plans",
    newValue: { status: "DRAFT", modality: "Prácticas profesionales", objectives: "Observación", durationUnit: "HOURS", durationValue: 60, intensityHours: 60 },
  })).toEqual([
    ["Estado", null, "Borrador"], ["Modalidad", null, "Prácticas profesionales"], ["Observaciones", null, "Observación"], ["Unidad de duración", null, "Horas"],
    ["Duración", null, "60"], ["Intensidad (horas)", null, "60"],
  ]);
});

it("muestra la condonación aunque el estado siga siendo GRADUATED", () => {
  expect(summary({ oldValue: { status: "GRADUATED", statusCause: "GRADUATION" },
    newValue: { status: "GRADUATED", cause: "CONDONATION" } })).toEqual([["Causa", "Egreso", "Condonación"]]);
});
