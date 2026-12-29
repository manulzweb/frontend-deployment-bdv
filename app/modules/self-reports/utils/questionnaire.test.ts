import { describe, expect, it } from "vitest";
import type { BankQuestion, QuestionnaireForm } from "../services/questionnaireService";
import { bandRanges, copyScores, hasErrors, initialDraft, toggleQuestion, toPayload, validateDraft, type QuestionnaireDraft } from "./questionnaire";

const binary = (id: string, yes: number | null, no: number | null): BankQuestion => ({
  id, code: id.toUpperCase(), text: id, responseType: "BINARY", required: true, scored: true, conditionOptionId: null,
  options: [{ id: `${id}-yes`, label: "Sí", value: "YES", score: yes }, { id: `${id}-no`, label: "No", value: "NO", score: no }],
});
const bank: BankQuestion[] = [
  binary("q1", null, null), binary("q2", 4, 0),
  { id: "q3", code: "Q3", text: "¿Cuál?", responseType: "OPEN_TEXT", required: false, scored: false, conditionOptionId: "q2-yes", options: [] },
];
const bands: QuestionnaireDraft["bands"] = { ON_ALERT: "0", NEUTRAL: "1,5", POSITIVE: "2.5", VERY_POSITIVE: "3,5" };
const valid: QuestionnaireDraft = { enabled: ["q1", "q2", "q3"], scores: { "q1-yes": "4", "q1-no": "0,25", "q2-yes": "0", "q2-no": "4" }, bands };

describe("initialDraft", () => {
  it("enables the whole bank without a version, leaving pending scores empty", () => {
    expect(initialDraft(bank, null)).toEqual({
      enabled: ["q1", "q2", "q3"], scores: { "q1-yes": "", "q1-no": "", "q2-yes": "4", "q2-no": "0" },
      bands: { ON_ALERT: "", NEUTRAL: "", POSITIVE: "", VERY_POSITIVE: "" },
    });
  });
  it("starts from the version in force", () => {
    const current: QuestionnaireForm = {
      id: "f", version: 2, active: true, createdAt: "", answerable: true, scoringComplete: true,
      trendBands: [{ trend: "NEUTRAL", minimum: 1.5 }], questions: [binary("q2", 1.5, 3)],
    };
    const draft = initialDraft(bank, current);
    expect(draft.enabled).toEqual(["q2"]);
    expect(draft.scores).toMatchObject({ "q2-yes": "1,5", "q2-no": "3" });
    expect(draft.bands.NEUTRAL).toBe("1,5");
  });
});

it("turns off a conditional question with the one it depends on and keeps the order of the bank", () => {
  expect(toggleQuestion(bank, ["q1", "q2", "q3"], "q2")).toEqual(["q1"]);
  expect(toggleQuestion(bank, ["q2"], "q1")).toEqual(["q1", "q2"]);
});

it("copies the scores by answer to enabled questions of the same type", () => {
  expect(copyScores(bank, valid, bank[0])).toMatchObject({ "q2-yes": "4", "q2-no": "0,25" });
  expect(copyScores(bank, { ...valid, enabled: ["q1"] }, bank[0])).toMatchObject({ "q2-yes": "0" });
});

describe("validateDraft", () => {
  it("accepts a complete scoring in either direction", () => {
    expect(hasErrors(validateDraft(bank, valid))).toBe(false);
    expect(hasErrors(validateDraft(bank, { ...valid, bands: { ON_ALERT: "3", NEUTRAL: "2", POSITIVE: "1", VERY_POSITIVE: "0" } }))).toBe(false);
  });
  it("asks for a question and for every score of the enabled ones", () => {
    expect(validateDraft(bank, { ...valid, enabled: [] }).questions).not.toBe("");
    const scores = { ...valid.scores, "q1-yes": "", "q1-no": "1,234" };
    expect(Object.keys(validateDraft(bank, { ...valid, scores }).scores)).toEqual(["q1-yes", "q1-no"]);
    expect(hasErrors(validateDraft(bank, { ...valid, scores, enabled: ["q2"] }))).toBe(false);
  });
  it.each([["1000"], ["-1"], ["x"]])("rejects the score %s", (score) => {
    expect(validateDraft(bank, { ...valid, scores: { ...valid.scores, "q1-yes": score } }).scores["q1-yes"]).toBeTruthy();
  });
  it("rejects repeated or unordered bands, and averages below every band", () => {
    expect(validateDraft(bank, { ...valid, bands: { ...bands, NEUTRAL: "2,5" } }).scale).not.toBe("");
    expect(validateDraft(bank, { ...valid, bands: { ...bands, NEUTRAL: "3" } }).scale).not.toBe("");
    expect(validateDraft(bank, { ...valid, bands: { ...bands, ON_ALERT: "1" } }).scale).toContain("0 o menos");
  });
});

it("sends only what the enabled questions need, with the bands from the lowest minimum", () => {
  expect(toPayload(bank, { ...valid, enabled: ["q2", "q3"], bands: { ON_ALERT: "3", NEUTRAL: "2", POSITIVE: "1", VERY_POSITIVE: "0" } })).toEqual({
    questionIds: ["q2", "q3"],
    scoring: {
      optionScores: [{ optionId: "q2-yes", score: 0 }, { optionId: "q2-no", score: 4 }],
      trendBands: [{ trend: "VERY_POSITIVE", minimum: 0 }, { trend: "POSITIVE", minimum: 1 }, { trend: "NEUTRAL", minimum: 2 }, { trend: "ON_ALERT", minimum: 3 }],
    },
  });
  expect(bandRanges(valid)).toMatchObject({ NEUTRAL: "Desde 1,5 y menos de 2,5", VERY_POSITIVE: "Desde 3,5" });
});
