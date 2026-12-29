import { expect, it } from "vitest";
import { formatAlertType } from "../schemas/alertSchemas";
import { alertText } from "./alertText";

it.each([
  ["Overall risk is HIGH. Self-report is ON_ALERT. Beneficiary was not promoted.", "El riesgo general es alto. El autorreporte está en alerta. El estudiante no fue promovido."],
  ["Semester progression requirements were not met.", "No se cumplieron los requisitos para pasar de semestre."],
  ["Self-report not submitted: March, Ventana 2.", "Autorreporte sin enviar: Marzo, Ventana 2."],
  ["Superseded by a later period.", "La reemplazó una alerta de un periodo posterior."],
])("traduce el texto automático «%s»", (raw, expected) => {
  expect(alertText(raw)).toBe(expected);
});

it("traduce el plan de mejora y respeta lo que escribe una persona", () => {
  expect(alertText("Review the unmet requirements for semester 3, agree on corrective actions with the student and reassess progress before the next promotion.")).toContain("semestre 3, acordar");
  expect(alertText("Se citó al estudiante.")).toBe("Se citó al estudiante.");
});

it("nombra la alerta de quien no fue promovido", () => {
  expect(formatAlertType("NOT_PROMOTED")).toBe("No promovido");
});
