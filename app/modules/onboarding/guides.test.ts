import { describe, expect, it } from "vitest";
import { adminSteps, hasGuide, SUPERVISOR_STEPS, type Progress } from "./guides";

const empty: Progress = {
  institutions: 0, programs: 0, operators: 0, publishedModels: false, periods: 0, students: 0, openPeriods: 0,
};

describe("guide of the first sign-in", () => {
  it("is only for the administrator and the supervisor", () => {
    expect(["ADMIN", "SUPERVISOR", "OPERADOR", "ESTUDIANTE"].map((role) => hasGuide(role as never))).toEqual([true, true, false, false]);
  });

  it("starts with universities and programs done when the base data is loaded", () => {
    const steps = adminSteps({ ...empty, institutions: 4, programs: 20, firstInstitutionId: "a b" });

    expect(steps.filter((step) => step.done).map((step) => step.id)).toEqual(["institutions", "programs"]);
    expect(steps.find((step) => !step.done)?.id).toBe("operators");
    expect(steps[1].actions[0].to).toBe("/instituciones/a%20b/programas");
  });

  it("asks the person to create the period before opening it", () => {
    const ids = adminSteps(empty).map((step) => step.id);

    expect(ids.indexOf("period")).toBeLessThan(ids.indexOf("open"));
    expect(adminSteps({ ...empty, periods: 1 }).find((step) => step.id === "open")?.done).toBe(false);
  });

  it("explains every step and offers where to go", () => {
    for (const step of [...adminSteps(empty), ...SUPERVISOR_STEPS]) {
      expect(step.how.length).toBeGreaterThan(0);
      expect(step.actions.length).toBeGreaterThan(0);
    }
  });
});
