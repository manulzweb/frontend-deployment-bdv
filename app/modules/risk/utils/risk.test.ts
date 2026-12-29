import { afterEach, describe, expect, it, vi } from "vitest";
import { criticalReasonText, indicatorLabel, splitAssessments, toRiskLevel } from "./risk";

describe("risk helpers", () => {
  it("maps the engine levels to the traffic light", () => {
    expect(toRiskLevel("HIGH")).toBe("high");
    expect(toRiskLevel("MINIMAL")).toBe("minimal");
    expect(toRiskLevel("NO_DATA")).toBe("none");
    expect(toRiskLevel(undefined)).toBe("none");
  });

  it("labels indicators in Spanish, also in camelCase", () => {
    expect(indicatorLabel("attendance_pct")).toBe("Asistencia");
    expect(indicatorLabel("estimatedGrade")).toBe("Nota estimada");
    expect(indicatorLabel("unknown_thing")).toBe("unknown_thing");
  });

  it("translates the critical reasons", () => {
    expect(criticalReasonText("Self-report is ON_ALERT.")).toBe("El autorreporte del estudiante está en alerta.");
    expect(criticalReasonText("Beneficiary was not promoted.")).toBe("El estudiante no fue promovido.");
  });

  it("splits the overall assessment from the dimensions and keeps the latest date", () => {
    const row = (dimension: string, calculatedAt: string) => ({ id: dimension, dimension, level: "LOW", trend: null, score: null, calculatedAt, periodId: "p" }) as never;
    const split = splitAssessments([row("OVERALL", "2026-12-01T10:00:00Z"), row("ACADEMIC", "2026-12-02T10:00:00Z")]);
    expect(split.overall?.dimension).toBe("OVERALL");
    expect(split.dimensions.map((d) => [d.dimension, Boolean(d.assessment)])).toEqual([
      ["ACADEMIC", true], ["WELLBEING", false], ["LIFE_PROJECT", false], ["CONDONATION", false],
    ]);
    expect(split.calculatedAt).toBe("2026-12-02T10:00:00Z");
  });
});

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; });

function backend(responses: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ method: string; url: string; body?: unknown }> = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return new Response(JSON.stringify({ token: "t" }), { status: 200 });
    if (url === `${API}/csrf-token`) return new Response(JSON.stringify({ csrfToken: "c" }), { status: 200 });
    calls.push({ method: init?.method ?? "GET", url: url.replace(API, ""), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const next = responses.shift()!;
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

async function service() {
  vi.resetModules();
  return (await import("../services/riskService")).riskService;
}

describe("riskService", () => {
  it("reads the latest assessment of a period", async () => {
    const calls = backend([{ body: { beneficiaryId: "b", periodId: "p", assessments: [
      { id: "a", beneficiaryId: "b", periodId: "p", dimension: "ACADEMIC", level: "HIGH", trend: "WORSENING", score: 80, calculatedAt: "2026-12-01T10:00:00Z", appliedRules: {} },
    ] } }]);
    const rows = await (await service()).current("b", "p");
    expect(rows?.[0]).toMatchObject({ dimension: "ACADEMIC", level: "HIGH", trend: "WORSENING" });
    expect(calls[0].url).toBe("/beneficiaries/b/risk-assessments/p");
  });

  it("returns null while the engine has not assessed the student", async () => {
    backend([{ status: 404, body: { statusCode: 404, message: "Assessment not found." } }]);
    expect(await (await service()).current("b", "p")).toBeNull();
  });

  it("reads an explanation without wellbeing indicators", async () => {
    backend([{ body: {
      beneficiaryId: "b", periodId: "p", calculatedAt: "2026-12-01T10:00:00Z",
      overall: { level: "HIGH", score: null, mode: "WORST", contributions: [{ dimension: "ACADEMIC", level: "HIGH", weight: 25 }], criticalReasons: [] },
      dimensions: [
        { dimension: "ACADEMIC", level: "HIGH", score: 80, indicators: [{ indicator: "attendance_pct", actual: 55, level: "HIGH", rule: { operator: "<", value: 60, level: "HIGH" } }] },
        { dimension: "WELLBEING", level: "LOW", score: 15 },
        { dimension: "LIFE_PROJECT", level: "HIGH", score: 89 },
      ],
    } }]);
    const explanation = await (await service()).explanation("b", "p");
    expect(explanation?.dimensions[1].indicators).toBeUndefined();
    expect(explanation?.dimensions[2]).toEqual({ dimension: "LIFE_PROJECT", level: "HIGH", score: 89 });
    expect(explanation?.dimensions[0].indicators?.[0].rule?.value).toBe(60);
  });

  it("sends the recalculation reason", async () => {
    const calls = backend([{ body: { queued: 0 } }]);
    await (await service()).recalculate("b", "p", "Notas corregidas");
    expect(calls[0]).toMatchObject({ method: "POST", url: "/beneficiaries/b/risk-assessments/p/recalculate", body: { reason: "Notas corregidas" } });
  });

  it("lists paginated risk history with period and dimension filters", async () => {
    const calls = backend([{
      body: {
        data: [{
          id: "ra-1", beneficiaryId: "b", periodId: "p-2", dimension: "ACADEMIC",
          level: "MODERATE", trend: "WORSENING", score: 62.5,
          calculatedAt: "2026-12-10T15:00:00.000Z",
          appliedRules: { matched: [{ indicator: "final_grade", operator: "<", value: 3.5 }] },
        }],
        meta: { page: 2, limit: 10, total: 11, totalPages: 2, hasNext: false, hasPrev: true },
      },
    }]);
    const page = await (await service()).history("b", { page: 2, limit: 10, periodId: "p-2", dimension: "ACADEMIC" });
    expect(calls[0].url).toBe("/beneficiaries/b/risk-assessments?page=2&limit=10&periodId=p-2&dimension=ACADEMIC");
    expect(page.data[0]).toMatchObject({ id: "ra-1", level: "MODERATE", score: 62.5 });
    expect(page.data[0].appliedRules).toBeTruthy();
  });
});
