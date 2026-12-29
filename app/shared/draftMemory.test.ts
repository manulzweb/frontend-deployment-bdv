import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearDrafts, forgetDraft, recallDraft, saveDraft, subscribeDrafts } from "./draftMemory";

const base = JSON.stringify({ reason: "" });

describe("draft memory of the modals", () => {
  beforeEach(clearDrafts);

  it("gives back what was typed", () => {
    saveDraft("user:1", base, { reason: "Cambio de cargo" });
    expect(recallDraft("user:1", base)).toEqual({ reason: "Cambio de cargo" });
    expect(recallDraft("user:2", base)).toBeUndefined();
  });

  it("ignores a draft written over data that changed since", () => {
    saveDraft("user:1", base, { reason: "Cambio de cargo" });
    expect(recallDraft("user:1", JSON.stringify({ reason: "otro" }))).toBeUndefined();
  });

  it("keeps nothing when the value goes back to the start", () => {
    saveDraft("user:1", base, { reason: "x" });
    saveDraft("user:1", base, { reason: "" });
    expect(recallDraft("user:1", base)).toBeUndefined();
  });

  it("forgets a key with its children, not the keys that only look alike", () => {
    for (const key of ["plan:1", "plan:1/reason", "plan:10"]) saveDraft(key, '""', "x");
    forgetDraft("plan:1");
    expect(recallDraft("plan:1", '""')).toBeUndefined();
    expect(recallDraft("plan:1/reason", '""')).toBeUndefined();
    expect(recallDraft("plan:10", '""')).toBe("x");
  });

  it("tells the subscribers when something changes", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDrafts(listener);
    saveDraft("a", '""', "x");
    forgetDraft("a");
    forgetDraft("a");
    unsubscribe();
    saveDraft("a", '""', "y");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
