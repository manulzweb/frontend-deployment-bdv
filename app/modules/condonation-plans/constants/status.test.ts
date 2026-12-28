import { PLAN_STATUSES } from "../services/planService";
import { describe, expect, it } from "vitest";
import { durationLabel, planDate, isActivePlan } from "./status";

describe("formato del plan", () => {
  it("nombra la duración en singular o plural", () => {
    expect(durationLabel(1, "MONTHS")).toBe("1 mes");
    expect(durationLabel(12, "WEEKS")).toBe("12 semanas");
  });
  it("muestra la fecha del calendario sin correr el día", () => {
    expect(planDate("2026-04-06")).toBe("6 abr 2026");
    expect(planDate("no-fecha")).toBe("—");
  });
});

describe("isActivePlan", () => {
  it("covers the plans in review or approved, not drafts, rejected, annulled or evaluated ones", () => {
    expect(PLAN_STATUSES.filter((status) => isActivePlan({ status }))).toEqual(["IN_REVIEW", "APPROVED", "IN_PROGRESS", "REPORT_SUBMITTED"]);
  });
});
