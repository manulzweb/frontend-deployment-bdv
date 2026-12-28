import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const plan = { id: "plan-1", beneficiaryId: "beneficiary-1", periodId: "period-1" };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const evidence = (id: string, planId: string | null) => ({
  id, planId, description: null, reviewComment: null, fileFormat: "PDF", sizeBytes: 1200,
  status: "PENDING", uploadedAt: "2026-12-28T12:00:00.000Z",
});

function backend(handler: (init?: RequestInit) => Response) {
  const urls: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "token" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "csrf" });
    urls.push(url.replace(API, ""));
    return handler(init);
  }) as typeof fetch;
  return urls;
}

async function load() {
  vi.resetModules();
  return import("./planEvidenceService");
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("planEvidenceService", () => {
  it("lists only the files of the plan", async () => {
    const urls = backend(() => json(200, {
      data: [evidence("a", "plan-1"), evidence("b", "plan-2"), evidence("c", null)],
      meta: { page: 1, limit: 100, total: 3, totalPages: 1, hasNext: false, hasPrev: false },
    }));
    const items = await (await load()).planEvidenceService.list(plan);
    expect(items.map((item) => item.id)).toEqual(["a"]);
    expect(urls).toEqual(["/beneficiaries/beneficiary-1/evidences?page=1&limit=100&periodId=period-1"]);
  });

  it("uploads the file linked to the plan, with the additional information only when written", async () => {
    const bodies: FormData[] = [];
    backend((init) => { bodies.push(init?.body as FormData); return json(201, evidence("new", "plan-1")); });
    const file = new File(["content"], "soporte.pdf", { type: "application/pdf" });
    const { planEvidenceService } = await load();
    await planEvidenceService.upload(plan, file, "  Horas de marzo  ");
    await planEvidenceService.upload(plan, file, "   ");
    expect(bodies[0].get("file")).toBe(file);
    expect(bodies[0].get("planId")).toBe("plan-1");
    expect(bodies[0].get("periodId")).toBe("period-1");
    expect(bodies[0].get("evidenceType")).toBe("CONDONATION_PLAN");
    expect(bodies[0].get("description")).toBe("Horas de marzo");
    expect(bodies[1].has("description")).toBe(false);
  });

  it("accepts files only in the statuses the backend allows to a student", async () => {
    const { acceptsEvidence } = await load();
    const { PLAN_STATUSES } = await import("./planService");
    expect(PLAN_STATUSES.filter(acceptsEvidence)).toEqual(["DRAFT", "APPROVED", "RETURNED", "IN_PROGRESS"]);
  });
});
