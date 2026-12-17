import { expect, it } from "vitest";
import { periodValidationSchema } from "./periodSchema";

it("admite un motivo opcional de hasta 500 caracteres al editar el periodo", () => {
  const schema = periodValidationSchema.pick(["code", "reason"]);
  expect(schema.isValidSync({ code: "A" })).toBe(true);
  expect(schema.isValidSync({ code: "A", reason: "a".repeat(500) })).toBe(true);
  expect(schema.isValidSync({ code: "A", reason: "a".repeat(501) })).toBe(false);
});

it("exige un día posterior al fin del periodo para el plazo de notas", () => {
  const schema = periodValidationSchema.pick(["endDate", "gradeDeadline"]);
  const endDate = "2027-06-30";
  expect(schema.isValidSync({ endDate, gradeDeadline: endDate })).toBe(false);
  expect(schema.isValidSync({ endDate, gradeDeadline: "2027-07-01" })).toBe(true);
});

it("no configura fechas separadas para cada corte", () => {
  expect("gradeCutoffWindows" in periodValidationSchema.fields).toBe(false);
});
