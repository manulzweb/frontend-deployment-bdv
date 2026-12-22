import { describe, expect, it } from "vitest";
import { ApiError } from "~/shared/api/httpClient";
import { closureActions, closureErrorText, englishLabel, missingForClosure, pendingCutoffs } from "./closure";
import { closureDetail } from "../__fixtures__/closure";

describe("closureActions", () => {
  it("lets the operator request the closure only while the record is editable", () => {
    const can = (status: Parameters<typeof closureActions>[0]) => closureActions(status, ["ficha:registrar"]);
    expect(can("OPEN")).toEqual({ request: true, approve: false, return: false });
    expect(can("CORRECTION_PENDING").request).toBe(true);
    expect(can("CLOSURE_REQUESTED")).toEqual({ request: false, approve: false, return: false });
    expect(can("CLOSED")).toEqual({ request: false, approve: false, return: false });
  });
  it("lets the administrator approve a request and return a requested or closed record", () => {
    const can = (status: Parameters<typeof closureActions>[0]) => closureActions(status, ["ficha:revisar"]);
    expect(can("OPEN")).toEqual({ request: false, approve: false, return: false });
    expect(can("CLOSURE_REQUESTED")).toEqual({ request: false, approve: true, return: true });
    expect(can("CLOSED")).toEqual({ request: false, approve: false, return: true });
  });
  it("offers nothing without permissions", () => {
    expect(closureActions("CLOSURE_REQUESTED", ["reportes:ver"])).toEqual({ request: false, approve: false, return: false });
  });
});

describe("missingForClosure", () => {
  it("is empty for a complete record", () => expect(missingForClosure(closureDetail())).toEqual([]));
  it("names the cutoffs that are missing or still a draft", () => {
    const detail = closureDetail({ cutoffGrades: [{ componentId: "c2", grade: 4, notGraded: false, status: "DRAFT" }] });
    expect(missingForClosure(detail)).toEqual(["Enviar la nota de Corte 1.", "Enviar la nota de Corte 2."]);
    expect(pendingCutoffs({ components: detail.gradingModel.components, cutoffGrades: detail.cutoffGrades })).toEqual(["Corte 1", "Corte 2"]);
  });
  it("asks for the extracurricular English until it is recorded with its result", () => {
    const model = { ...closureDetail().gradingModel, englishMode: "EXTRACURRICULAR" as const };
    const record = { applies: true, grade: null, passed: null, languageLevel: null };
    expect(missingForClosure(closureDetail({ gradingModel: model }))).toEqual(["Registrar el inglés extracurricular."]);
    expect(missingForClosure(closureDetail({ gradingModel: model, englishRecord: record }))).toEqual(["Registrar la nota de inglés extracurricular."]);
    expect(missingForClosure(closureDetail({ gradingModel: model, englishRecord: { ...record, applies: false } }))).toEqual([]);
  });
  it("asks for observations when the student is at risk or failed", () => {
    expect(missingForClosure(closureDetail({ academicStatus: "FAILED", observations: "  " }))).toHaveLength(1);
    expect(missingForClosure(closureDetail({ academicStatus: "AT_RISK", observations: "Tutorías" }))).toEqual([]);
  });
});

it("describes the English result", () => {
  const model = closureDetail().gradingModel;
  expect(englishLabel({ gradingModel: model, englishRecord: null })).toBe("No aplica");
  expect(englishLabel({ gradingModel: { ...model, englishMode: "EXTRACURRICULAR" }, englishRecord: null })).toBe("Sin registrar");
  expect(englishLabel({ gradingModel: { ...model, englishMode: "EXTRACURRICULAR" }, englishRecord: { applies: true, grade: 4.2, passed: true, languageLevel: "B1" } }))
    .toBe("4,2 · Aprobado · B1");
});

describe("closureErrorText", () => {
  it.each([
    [409, "Cannot request or approve closure with pending cutoffs: Corte 2, Corte 3.", "No se puede cerrar: faltan notas por enviar (Corte 2, Corte 3)."],
    [409, "Tracking record cannot transition from CLOSED to CLOSURE_REQUESTED.", "La ficha ya está en «Cerrada» y no permite este paso."],
    [403, "Forbidden", "Tu rol no permite esta acción sobre la ficha."],
    [500, "Internal server error", "Falló."],
  ])("translates %i %s", (status, message, expected) => {
    expect(closureErrorText(new ApiError(status, message), "Falló.")).toBe(expected);
  });
});
