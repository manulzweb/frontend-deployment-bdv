import { describe, expect, it } from "vitest";
import { sanitizeApiMessage } from "./httpClient";

const id = "9de0a30f-1111-4222-8333-444455556666";

describe("sanitizeApiMessage", () => {
  it.each([
    [`IES "${id}" is not ready to register beneficiaries yet.`, "La institución aún se está preparando para recibir beneficiarios. Intenta de nuevo en unos segundos."],
    [`Program "${id}" is inactive.`, "El programa está inactivo."],
    [`Program "${id}" does not exist in IES "${id}".`, "El programa no pertenece a la institución seleccionada."],
    [`IES "${id}" does not exist.`, "La institución no existe."],
  ])("maps %s", (input, expected) => {
    expect(sanitizeApiMessage(input)).toBe(expected);
  });

  it("strips uuids and quotes from unknown messages", () => {
    expect(sanitizeApiMessage(`Thing "${id}" is broken`)).toBe("Thing is broken");
  });

  it("leaves clean messages untouched", () => {
    expect(sanitizeApiMessage("Invalid input")).toBe("Invalid input");
  });
});
