import { expect, it } from "vitest";
import { emptyModelForm, toContent } from "../schemas/modelForm";
import { emptySimulationInput, simulate } from "./simulator";

it.each([
  ["", null],
  ["0", "AT_RISK"],
  ["3,49", "AT_RISK"],
  ["3.50", "ON_TRACK"],
  ["3,51", "ON_TRACK"],
])("compara la nota parcial '%s' con la aprobatoria aunque exista un umbral antiguo", (grade, status) => {
  const model = { ...toContent(emptyModelForm()), decimals: 2, passingGrade: 3.5, riskThreshold: 4 };
  const input = emptySimulationInput(3);
  input.grades[0] = grade;
  expect(simulate(model, "CUTOFFS", input).status).toBe(status);
});

it("mantiene la decisión final separada de la alerta provisional", () => {
  const model = { ...toContent(emptyModelForm()), passingGrade: 3.5, riskThreshold: null };
  const input = emptySimulationInput(3);
  input.grades = ["3", "3", "3"];
  expect(simulate(model, "CUTOFFS", input).status).toBe("FAILED");
  input.grades.fill("3,5");
  expect(simulate(model, "CUTOFFS", input).status).toBe("APPROVED");
});
