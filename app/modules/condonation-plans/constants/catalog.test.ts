import { describe, expect, it } from "vitest";
import { catalogLabel, catalogOptions } from "./catalog";

const item = (id: string, name: string, isOther = false) => ({ id, name, isOther });

describe("catalogLabel", () => {
  it("shows English demo names in Spanish", () => {
    expect(catalogLabel(item("a", "community tutoring"))).toBe("Tutoría comunitaria");
    expect(catalogLabel(item("b", "Other", true))).toBe("Otra");
  });

  it("keeps Spanish names as they are", () => {
    expect(catalogLabel(item("c", "Semilleros"))).toBe("Semilleros");
  });
});

describe("catalogOptions", () => {
  it("keeps the ids and lists each name once", () => {
    expect(catalogOptions([item("s", "Semilleros"), item("o1", "Other", true), item("o2", "Otra", true)])).toEqual([
      { id: "s", label: "Semilleros" },
      { id: "o1", label: "Otra" },
    ]);
  });
});
