import { expect, it } from "vitest";
import { excessHours } from "./RecordActivityModal";

const plan = (completedHours: number, totalIntensityHours: number) => ({
  progress: { completedHours, totalIntensityHours, completionPercentage: 0 },
});

it("cuenta solo las horas que pasan de las aprobadas", () => {
  expect(excessHours(plan(70, 80), 10)).toBe(0);
  expect(excessHours(plan(70, 80), 12.5)).toBe(2.5);
  expect(excessHours(plan(0, 80), 80)).toBe(0);
  expect(excessHours(plan(0, 80), 81)).toBe(1);
});

it("no marca exceso sin horas aprobadas ni con horas inválidas", () => {
  expect(excessHours(plan(0, 0), 10)).toBe(0);
  expect(excessHours(plan(70, 80), Number.NaN)).toBe(0);
});
