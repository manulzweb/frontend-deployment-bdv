import { expect, it } from "vitest";
import { NO_OBSERVATIONS, observationsPayload, observationsValue } from "./observations";

it("sends the trimmed observations", () => {
  expect(observationsPayload("  Apoyar ")).toEqual({ observations: "Apoyar" });
});

it("leaves empty observations out of the body", () => {
  expect(observationsPayload("   ")).toEqual({});
  expect(observationsPayload("", null)).toEqual({});
  expect(observationsPayload("", NO_OBSERVATIONS)).toEqual({});
});

it("replaces the saved observations when a correction clears them", () => {
  expect(observationsPayload("", "Apoyar")).toEqual({ observations: NO_OBSERVATIONS });
});

it("edits missing observations and the placeholder as an empty field", () => {
  expect(observationsValue(null)).toBe("");
  expect(observationsValue(NO_OBSERVATIONS)).toBe("");
  expect(observationsValue("Apoyar")).toBe("Apoyar");
});
