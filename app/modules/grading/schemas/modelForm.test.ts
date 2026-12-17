import { expect, it } from "vitest";
import { emptyModelForm, formFromContent, toContent, validateModelForm } from "./modelForm";

it("valida decimales e indicadores antes de guardar el borrador", () => {
  const form = emptyModelForm();
  form.code = "MODELO";
  form.name = "Modelo";
  form.decimals = 3;
  form.promotionRules = [{ key: "1", indicator: "a".repeat(101), operator: "=", value: "1", blocking: true }];
  form.riskRules = [{ key: "2", dimension: "ACADEMIC", indicator: "a".repeat(101), operator: "=", value: "1", level: "LOW", weight: "" }];
  expect(Object.keys(validateModelForm(form))).toEqual(["decimals", "promotionRules.0.indicator", "riskRules.0.indicator"]);
  form.decimals = 2;
  form.promotionRules[0].indicator = form.riskRules[0].indicator = "a".repeat(100);
  expect(validateModelForm(form)).toEqual({});
});

it("limita ambas listas, bloquea la escala y deriva el riesgo de la aprobatoria", () => {
  const form = emptyModelForm();
  form.scaleMin = "1";
  form.scaleMax = "11";
  form.passingGrade = "3.7";
  form.promotionRules = Array(6).fill({indicator:"grade",value:"3",operator:">="});
  form.riskRules = Array(6).fill({indicator:"grade",value:"3",operator:"<",weight:""});
  expect(Object.keys(validateModelForm(form))).toEqual(expect.arrayContaining(["scaleMin","scaleMax","promotionRules","riskRules"]));
  form.promotionRules.pop();
  form.riskRules.pop();
  form.scaleMin = "0";
  form.scaleMax = "10";
  expect(validateModelForm(form).promotionRules).toBeUndefined();
  expect(validateModelForm(form).riskRules).toBeUndefined();
  expect(toContent(form).riskThreshold).toBe(3.7);
});

it("adapta el mínimo histórico y deriva el umbral al editar sin recortar el máximo en silencio", () => {
  const old = { ...toContent(emptyModelForm()), scaleMin: 1, scaleMax: 20, riskThreshold: 2 };
  const form = formFromContent(old, { name: "Modelo", code: "A", modelType: "CUTOFFS" });
  expect(form.scaleMin).toBe("0");
  expect(form.scaleMax).toBe("20");
  expect(validateModelForm(form).scaleMax).toBeDefined();
  form.scaleMax = "10";
  form.passingGrade = "6,25";
  expect(validateModelForm(form)).toEqual({});
  expect(toContent(form)).toMatchObject({ scaleMin: 0, scaleMax: 10, passingGrade: 6.25, riskThreshold: 6.25 });
});

it("detecta errores de precisión y ponderación que rechazaría la API", () => {
  const form = { ...emptyModelForm(), code: "A", name: "A", scaleMax: "5,001", passingGrade: "3.125" };
  form.components[0].weightPct = "0";
  expect(Object.keys(validateModelForm(form))).toEqual(["scaleMax", "passingGrade", "components.0.weightPct"]);
  form.scaleMax = "5,01";
  form.passingGrade = "3.14";
  form.components[0].weightPct = "";
  expect(validateModelForm(form)).toEqual({});
});

it("solicita los parámetros de seguimiento solo cuando se activan", () => {
  const form = { ...emptyModelForm(), code: "A", name: "A" };
  expect(validateModelForm(form)).toEqual({});
  form.tracksAttendance = true;
  form.tracksFailedSubjects = true;
  form.englishMode = "CURRICULAR";
  expect(Object.keys(validateModelForm(form)).sort()).toEqual(["englishPassingGrade", "maxFailedSubjects", "minAttendancePct"]);
  form.minAttendancePct = "85";
  form.maxFailedSubjects = "0";
  form.englishPassingGrade = "3";
  expect(validateModelForm(form)).toEqual({});
});
