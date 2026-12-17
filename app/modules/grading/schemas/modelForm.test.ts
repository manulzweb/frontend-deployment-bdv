import { expect, it } from "vitest";
import { emptyModelForm, validateModelForm } from "./modelForm";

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
