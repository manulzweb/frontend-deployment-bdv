import { expect, it } from "vitest";
import { meAdmin, meOperador, meSupervisor, meEstudiante } from "~/features/auth/__fixtures__/me";
import { usuarioSchema } from "~/features/auth/schemas";
import { statusLabel, statusOptions } from "./status";

const [admin, operator, supervisor, student] = [meAdmin, meOperador, meSupervisor, meEstudiante].map(u => usuarioSchema.parse(u));
const active = { status: "ACTIVE", statusCause: null } as const;
const suspended = { status: "SUSPENDED", statusCause: "SUSPENSION" } as const;
const loss = { status: "WITHDRAWN", statusCause: "BENEFIT_LOSS" } as const;

it("agrupa las causas bajo las cuatro etiquetas de estado", () => {
  expect(statusLabel("ACTIVE")).toBe("Activo");
  expect(statusLabel("SUSPENDED")).toBe("Suspendido");
  expect(statusLabel("WITHDRAWN")).toBe("Perdió el beneficio");
  expect(statusLabel("GRADUATED")).toBe("Condonado");
});

it("solo permite al administrador registrar egreso y pérdida tras suspensión", () => {
  expect(statusOptions(active, operator).map(c => c.cause)).toEqual(["SUSPENSION", "DEFERRAL", "WITHDRAWAL"]);
  expect(statusOptions(active, admin).map(c => c.cause)).toEqual(["SUSPENSION", "DEFERRAL", "WITHDRAWAL", "GRADUATION"]);
  expect(statusOptions(suspended, operator)).toEqual([{ status: "ACTIVE" }, { status: "WITHDRAWN", cause: "WITHDRAWAL" }]);
  expect(statusOptions(suspended, admin).map(c => c.cause)).toEqual([undefined, "WITHDRAWAL", "BENEFIT_LOSS"]);
  expect(statusOptions({ ...suspended, statusCause: "DEFERRAL" }, admin)).toEqual(statusOptions(suspended, operator));
  expect(statusOptions(active, supervisor)).toEqual([]);
  expect(statusOptions(active, student)).toEqual([]);
});

it("solo revierte una pérdida y conserva los estados finales", () => {
  for (const user of [admin, supervisor]) {
    expect(statusOptions(loss, user)).toEqual([{ status: "SUSPENDED", cause: "SUSPENSION" }]);
    expect(statusOptions({ ...loss, statusCause: "WITHDRAWAL" }, user)).toEqual([]);
    expect(statusOptions({ status: "GRADUATED", statusCause: "GRADUATION" }, user)).toEqual([]);
  }
  expect(statusOptions(loss, operator)).toEqual([]);
});
