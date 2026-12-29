import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAdmin, meEstudiante, meOperador, meSupervisor } from "~/features/auth/__fixtures__/me";
import { usuarioSchema, type Usuario } from "~/features/auth/schemas";
import type { CondonationPlanDetail, PlanStatus } from "../services/planService";
import { PlanEvidencePanel } from "./PlanEvidencePanel";

let currentUser: Usuario | null = null;
vi.mock("~/features/auth/session", () => ({ useUsuario: () => currentUser }));
afterEach(() => { currentUser = null; });

function offersUpload(me: unknown, status: PlanStatus) {
  currentUser = usuarioSchema.parse(me);
  const plan = { id: "plan-1", beneficiaryId: "ben-1", periodId: "p-1", status } as CondonationPlanDetail;
  return renderToStaticMarkup(createElement(PlanEvidencePanel, { plan })).includes("Subir archivo");
}

describe("PlanEvidencePanel", () => {
  it.each(["DRAFT", "REJECTED", "APPROVED", "IN_PROGRESS"] as const)("deja al operador subir archivos con el plan en %s", (status) => {
    expect(offersUpload(meOperador, status)).toBe(true);
  });

  it.each(["IN_REVIEW", "REPORT_SUBMITTED", "COMPLETED", "ANNULLED"] as const)("no ofrece subir archivos con el plan en %s", (status) => {
    expect(offersUpload(meOperador, status)).toBe(false);
  });

  it("respeta el permiso de cada rol; el estudiante usa el formulario de su plan", () => {
    expect(offersUpload(meAdmin, "IN_PROGRESS")).toBe(true);
    expect(offersUpload(meSupervisor, "IN_PROGRESS")).toBe(false);
    expect(offersUpload(meEstudiante, "IN_PROGRESS")).toBe(false);
  });
});
