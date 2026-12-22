import { expect, it } from "vitest";
import type { PlanVersionContent } from "../services/planService";
import { versionChanges, versionFields } from "./versionChanges";

const names = { activityName: (id: string) => (id === "c-1" ? "Jornadas de apoyo" : "Tutoría"), periodCode: () => "2026-2" };
const content = (data: Partial<PlanVersionContent> = {}): PlanVersionContent => ({
  periodId: "per-1", modality: "Voluntariado", year: 2026, observations: "Apoyar", durationValue: 20,
  durationUnit: "HOURS", intensityHours: 20, startDate: "2026-12-01", endDate: "2026-12-20",
  activities: [{ catalogItemId: "c-1", description: null, committedHours: 20 }], ...data,
});

it("muestra el contenido con los nombres del panel", () => {
  const fields = versionFields(content(), names);
  expect(fields.find((f) => f.label === "Periodo")?.value).toBe("2026-2");
  expect(fields.find((f) => f.label === "Actividades")?.value).toBe("Jornadas de apoyo · 20 h");
  expect(fields.find((f) => f.label === "Observaciones")?.value).toBe("Apoyar");
  expect(versionFields(content({ observations: null }), names).find((f) => f.label === "Observaciones")?.value).toBe("Sin observaciones.");
});

it("lista solo los campos que cambiaron entre dos versiones", () => {
  const changes = versionChanges(content(), content({
    durationValue: 28, intensityHours: 28,
    activities: [{ catalogItemId: "c-1", description: null, committedHours: 20 }, { catalogItemId: "c-2", description: null, committedHours: 8 }],
  }), names);
  expect(changes).toEqual([
    { label: "Duración", before: "20 horas", after: "28 horas" },
    { label: "Horas comprometidas", before: "20 h", after: "28 h" },
    { label: "Actividades", before: "Jornadas de apoyo · 20 h", after: "Jornadas de apoyo · 20 h\nTutoría · 8 h" },
  ]);
});

it("no lista cambios entre versiones iguales", () => {
  expect(versionChanges(content(), content(), names)).toEqual([]);
});
