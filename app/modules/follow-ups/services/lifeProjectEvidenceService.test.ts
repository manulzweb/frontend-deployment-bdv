import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const evidence = (id: string, trackingRecordId: string | null, evidenceType = "LIFE_PROJECT") => ({
  id,
  beneficiaryId: "beneficiary-1",
  planId: null,
  interviewId: null,
  trackingRecordId,
  previousEvidenceId: null,
  reviewComment: null,
  reviewedAt: null,
  reviewedById: null,
  periodId: "period-1",
  evidenceType,
  description: null,
  fileFormat: "PDF",
  sizeBytes: 1200,
  fileHash: "a".repeat(64),
  version: 1,
  status: "PENDING",
  uploadedById: "user-1",
  uploadedAt: "2026-12-28T12:00:00.000Z",
});

function backend(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const urls: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "token" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "csrf" });
    urls.push(url.replace(API, ""));
    return handler(url, init);
  }) as typeof fetch;
  return urls;
}

async function loadService() {
  vi.resetModules();
  return (await import("./lifeProjectEvidenceService")).lifeProjectEvidenceService;
}

afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

describe("lifeProjectEvidenceService", () => {
  it("lists only project-life evidence linked to the requested tracking record", async () => {
    const urls = backend(() => json(200, {
      data: [
        evidence("evidence-1", "tracking-1"),
        evidence("evidence-2", "tracking-2"),
        evidence("evidence-3", "tracking-1", "OTHER"),
      ],
      meta: { page: 1, limit: 100, total: 3, totalPages: 1, hasNext: false, hasPrev: false },
    }));

    const items = await (await loadService()).list("beneficiary-1", "period-1", "tracking-1");

    expect(items.map((item) => item.id)).toEqual(["evidence-1"]);
    expect(urls).toEqual(["/beneficiaries/beneficiary-1/evidences?page=1&limit=100&periodId=period-1"]);
  });

  it("uploads a multipart evidence linked to the beneficiary, period, and tracking record", async () => {
    const submitted: { body?: FormData } = {};
    const urls = backend((url, init) => {
      if (init?.method === "POST") submitted.body = init.body as FormData;
      return json(201, evidence("evidence-new", "tracking-1"));
    });
    const file = new File(["content"], "plan.pdf", { type: "application/pdf" });

    const saved = await (await loadService()).upload({
      beneficiaryId: "beneficiary-1",
      periodId: "period-1",
      trackingRecordId: "tracking-1",
      file,
      description: "  Metas del semestre  ",
    });

    expect(saved.id).toBe("evidence-new");
    expect(urls).toEqual(["/beneficiaries/beneficiary-1/evidences"]);
    expect(submitted.body?.get("file")).toBe(file);
    expect(submitted.body?.get("periodId")).toBe("period-1");
    expect(submitted.body?.get("trackingRecordId")).toBe("tracking-1");
    expect(submitted.body?.get("evidenceType")).toBe("LIFE_PROJECT");
    expect(submitted.body?.get("description")).toBe("Metas del semestre");
  });

  it("rejects malformed evidence responses", async () => {
    backend(() => json(200, {
      data: [{ ...evidence("bad", "tracking-1"), status: "UNKNOWN" }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
    }));
    await expect((await loadService()).list("beneficiary-1", "period-1", "tracking-1"))
      .rejects.toThrow("formato esperado");
  });

  it("downloads a file through the authenticated evidence endpoint and keeps its server filename", async () => {
    const urls = backend(() => new Response("file bytes", {
      status: 200,
      headers: { "Content-Disposition": 'attachment; filename="evidence-file.doc"' },
    }));

    const downloaded = await (await loadService()).download("beneficiary-1", "evidence-1");

    expect(downloaded.fileName).toBe("evidence-file.doc");
    expect(await downloaded.blob.text()).toBe("file bytes");
    expect(urls).toEqual(["/beneficiaries/beneficiary-1/evidences/evidence-1/file"]);
  });
});
