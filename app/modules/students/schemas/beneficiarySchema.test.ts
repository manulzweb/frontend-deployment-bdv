import { expect, it } from "vitest";
import { statusChangeSchema } from "./beneficiarySchema";

it("valida el estado, la fecha efectiva y el límite del motivo", () => {
  const change = { status: "DEFERRED", effectiveDate: "2028-02-29", reason: "a".repeat(500) };
  expect(statusChangeSchema.isValidSync(change)).toBe(true);
  for (const invalid of [{ status: "INACTIVE" }, { effectiveDate: "2026-02-29" }, { reason: "a".repeat(501) }]) {
    expect(statusChangeSchema.isValidSync({ ...change, ...invalid })).toBe(false);
  }
});
