import { describe, expect, it } from "vitest";
import { institutionValidationSchema } from "./institutionSchema";

const baseValues = {
  name: "Universidad del Norte",
  taxId: "890102257-3",
  contactName: "",
  email: "",
  phone: "",
  address: "",
  website: "",
  reason: "",
  status: "ACTIVE" as const,
};

describe("institutionValidationSchema.reason", () => {
  it("acepta un motivo de hasta 500 caracteres", async () => {
    await expect(
      institutionValidationSchema.validateAt("reason", { reason: "a".repeat(500) }),
    ).resolves.toBeDefined();
  });

  it("rechaza un motivo de más de 500 caracteres", async () => {
    await expect(
      institutionValidationSchema.validate({ ...baseValues, reason: "a".repeat(501) }),
    ).rejects.toThrow("Máximo 500 caracteres");
  });
});
