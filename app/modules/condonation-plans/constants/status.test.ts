import { describe, expect, it } from "vitest";
import { durationLabel, planDate } from "./status";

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
