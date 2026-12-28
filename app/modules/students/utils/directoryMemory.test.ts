import { describe, expect, it } from "vitest";
import { recallDirectory, rememberDirectory } from "./directoryMemory";

describe("directoryMemory", () => {
  it("keeps the search and filters but not the open file", () => {
    rememberDirectory(new URLSearchParams("q=ana&riskLevel=HIGH&ver=ben-1"));
    expect(recallDirectory()).toBe("q=ana&riskLevel=HIGH");
    rememberDirectory(new URLSearchParams());
    expect(recallDirectory()).toBe("");
  });
});
