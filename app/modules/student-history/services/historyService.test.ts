import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const meta = { page: 1, limit: 10, total: 0, totalPages: 0, hasNext: false, hasPrev: false };

function backend(answer: (path: string) => unknown) {
  const paths: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const path = String(input).replace(API, "");
    if (path === "/auth/refresh") return Response.json({ token: "t" });
    paths.push(path);
    return Response.json(answer(path));
  }) as typeof fetch;
  return paths;
}

async function loadService() {
  vi.resetModules();
  return (await import("./historyService")).historyService;
}

const snapshot = {
  grade: 3, cumulativeGrade: null, progressPct: null, gradedOn: "2026-08-20", notGraded: false,
  notGradedReason: null, notes: null, status: "SUBMITTED", correctionReason: null,
};
const entry = (id: string, changedAt: string) => ({
  id, action: "UPDATE", changedById: "u-1", changedByName: "Ana", changedAt, reason: null, previousValue: null, newValue: snapshot,
});

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("historyService", () => {
  it("joins the changes of every cutoff, newest first", async () => {
    const paths = backend((path) => ({
      cutoffId: "x",
      entries: path.includes("/g-1/")
        ? [entry("a", "2026-08-01T10:00:00.000Z"), entry("c", "2026-10-01T10:00:00.000Z")]
        : [entry("b", "2026-09-01T10:00:00.000Z")],
    }));
    const changes = await (await loadService()).gradeChanges({
      id: "rec-1", periodId: "p", periodCode: "2026-2",
      components: [{ id: "c-1", position: 1 }, { id: "c-2", position: 2 }],
      cutoffGrades: [{ id: "g-1", componentId: "c-1" }, { id: "g-2", componentId: "c-2" }],
    });
    expect(paths).toEqual(["/tracking-records/rec-1/cutoff-grades/g-1/history", "/tracking-records/rec-1/cutoff-grades/g-2/history"]);
    expect(changes.map((change) => [change.id, change.cutoffLabel])).toEqual([["c", "Corte 1"], ["b", "Corte 2"], ["a", "Corte 1"]]);
  });

  it("reads the scale of the grades, or none when the record fails", async () => {
    backend(() => ({ gradingModel: { scaleMin: 0, scaleMax: 5, name: "x" } }));
    expect(await (await loadService()).gradeScale("rec-1")).toEqual({ scaleMin: 0, scaleMax: 5 });
    backend(() => ({}));
    expect(await (await loadService()).gradeScale("rec-1")).toBeNull();
  });

  it("reads every page of the risk history", async () => {
    const assessment = (id: string) => ({ id, dimension: "OVERALL", level: "LOW", trend: null, score: null, calculatedAt: "2026-08-01T10:00:00.000Z", periodId: "p" });
    const paths = backend((path) => (path.includes("page=1&")
      ? { data: [assessment("a")], meta: { ...meta, hasNext: true } } : { data: [assessment("b")], meta: { ...meta, page: 2 } }));
    const items = await (await loadService()).risk("ben-1", { dimension: "OVERALL" });
    expect(items.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(paths).toHaveLength(2);
  });

  it("sends only the wellbeing filters that are set", async () => {
    const paths = backend(() => ({ data: [], meta }));
    await (await loadService()).wellbeing("ben-1", { periodId: "per-1", dimension: "WELLBEING", indicator: "", from: "2026-08-01", to: "" });
    const url = new URL(paths[0], API);
    expect(url.pathname).toBe("/beneficiaries/ben-1/wellbeing-indicators");
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: "1", limit: "100", periodId: "per-1", dimension: "WELLBEING", from: "2026-08-01" });
  });
});
