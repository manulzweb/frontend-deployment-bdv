import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAdmin, meSupervisor } from "~/features/auth/__fixtures__/me";
import { usuarioSchema, type Usuario } from "~/features/auth/schemas";
import type { CondonationPlanDetail } from "../services/planService";
import { PlanClosurePanel } from "./PlanClosurePanel";

let currentUser: Usuario | null = null;
vi.mock("~/features/auth/session", () => ({
  useUsuario: () => currentUser,
}));

afterEach(() => {
  currentUser = null;
});

function planWithStatus(status: CondonationPlanDetail["status"]): CondonationPlanDetail {
  return {
    id: "plan-1",
    iesId: "ies-1",
    beneficiaryId: "ben-1",
    periodId: "p-1",
    modality: "Servicio social comunitario",
    year: 2026,
    durationValue: 40,
    durationUnit: "HOURS",
    intensityHours: 40,
    startDate: "2026-08-01",
    endDate: "2026-11-30",
    status,
    version: 1,
    observations: null,
    isLocked: false,
    reviewNotes: null,
    rejectionCount: 0,
    trafficLight: null,
    approvedAt: null,
    createdAt: "2026-08-01T00:00:00Z",
    updatedAt: "2026-08-01T00:00:00Z",
    activities: [],
    progress: { completedHours: 0, totalIntensityHours: 40, completionPercentage: 0 },
    evidenceCounts: { PENDING: 0, ACCEPTED: 0, REJECTED: 0 },
  };
}

describe("PlanClosurePanel", () => {
  it("oculta Anular plan para SUPERVISOR y lo mantiene para ADMIN", () => {
    currentUser = usuarioSchema.parse(meSupervisor);
    const supHtml = renderToStaticMarkup(
      createElement(PlanClosurePanel, {
        plan: planWithStatus("IN_PROGRESS"),
        onSaved: () => undefined,
        onRefresh: () => undefined,
      }),
    );
    expect(supHtml).toBe("");
    expect(supHtml).not.toContain("Anular plan");

    currentUser = usuarioSchema.parse(meAdmin);
    const adminHtml = renderToStaticMarkup(
      createElement(PlanClosurePanel, {
        plan: planWithStatus("IN_PROGRESS"),
        onSaved: () => undefined,
        onRefresh: () => undefined,
      }),
    );
    expect(adminHtml).toContain("Anulación del plan");
    expect(adminHtml).toContain("Anular plan");
  });
});
