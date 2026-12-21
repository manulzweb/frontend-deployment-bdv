import { describe, expect, it } from "vitest";
import { matchesQuery, normalize, periodCode } from "./search";

describe("normalize", () => {
  it("drops accents, case and extra spaces", () => {
    expect(normalize("  SofÍa   Arrieta ")).toBe("sofia arrieta");
  });
});

describe("matchesQuery", () => {
  const name = "Sofía Arrieta Padilla";

  it("matches every word anywhere, not only the first letter", () => {
    expect(matchesQuery(name, "sofia")).toBe(true);
    expect(matchesQuery(name, "rrieta")).toBe(true);
    expect(matchesQuery(name, "padilla sofía")).toBe(true);
    expect(matchesQuery(name, "sofia  arrieta ")).toBe(true);
  });

  it("fails when a word is missing", () => {
    expect(matchesQuery(name, "sofia garcia")).toBe(false);
  });

  it("matches everything with an empty query", () => {
    expect(matchesQuery(name, "   ")).toBe(true);
  });
});

describe("periodCode", () => {
  it("joins the year and the cut-off", () => {
    expect(periodCode("2026", "2")).toBe("2026-2");
  });
});
