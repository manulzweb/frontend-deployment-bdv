import { describe, expect, it } from "vitest";
import { sanitizeApiMessage } from "./httpClient";

const id = "9de0a30f-1111-4222-8333-444455556666";

describe("sanitizeApiMessage", () => {
  it.each([
    [`IES "${id}" is not ready to register beneficiaries yet.`, "La institución aún se está preparando para recibir beneficiarios. Intenta de nuevo en unos segundos."],
    [`Program "${id}" is inactive.`, "El programa está inactivo."],
    [`Program "${id}" does not exist in IES "${id}".`, "El programa no pertenece a la institución seleccionada."],
    [`IES "${id}" does not exist.`, "La institución no existe."],
    ["A condonation plan cannot change from IN_REVIEW to IN_REVIEW.", "El plan ya no está en un estado que permita este paso. Actualiza la página."],
    ["A condonation plan in IN_REVIEW cannot be edited; only DRAFT and REJECTED plans can.", "El plan está bloqueado: solo se corrige en borrador o rechazado."],
    ["The condonation plan status changed meanwhile; read it again and retry.", "Otra persona cambió el plan mientras tanto. Actualiza la página e intenta de nuevo."],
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
