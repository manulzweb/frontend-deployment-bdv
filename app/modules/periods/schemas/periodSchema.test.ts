import { expect, it } from "vitest";
import { periodValidationSchema } from "./periodSchema";

it("admite un motivo opcional de hasta 500 caracteres al editar el periodo", () => {
  const schema = periodValidationSchema.pick(["code", "reason"]);
  expect(schema.isValidSync({ code: "A" })).toBe(true);
  expect(schema.isValidSync({ code: "A", reason: "a".repeat(500) })).toBe(true);
  expect(schema.isValidSync({ code: "A", reason: "a".repeat(501) })).toBe(false);
});
