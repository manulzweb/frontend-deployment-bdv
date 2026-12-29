import { afterEach, describe, expect, it, vi } from "vitest";
import { reviewEvidencePayloadSchema } from "../schemas/evidenceSchemas";
import {
  downloadBeneficiaryEvidence,
  filenameFromDisposition,
  listBeneficiaryEvidences,
  reviewEvidence,
} from "./evidenceReviewService";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const sampleEvidence = {
  id: "11111111-1111-4111-8111-111111111111",
  beneficiaryId: "ben-1",
  planId: "plan-1",
  interviewId: null,
  trackingRecordId: null,
  previousEvidenceId: null,
  reviewComment: null,
  reviewedAt: null,
  reviewedById: null,
  periodId: "per-1",
  evidenceType: "CONDONATION_PLAN",
  description: "Certificado firmado",
  fileFormat: "PDF" as const,
  sizeBytes: 2048,
  fileHash: "a".repeat(64),
  version: 1,
  status: "PENDING" as const,
  uploadedById: "u-1",
  uploadedAt: "2026-12-20T14:00:00.000Z",
};

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("reviewEvidencePayloadSchema", () => {
  it("exige comentario no vacío al rechazar y permite omitirlo al aceptar", () => {
    expect(reviewEvidencePayloadSchema.safeParse({ status: "REJECTED" }).success).toBe(false);
    expect(reviewEvidencePayloadSchema.safeParse({ status: "REJECTED", comment: "   " }).success).toBe(false);
    expect(reviewEvidencePayloadSchema.safeParse({ status: "REJECTED", comment: "Documento ilegible" }).success).toBe(true);
    expect(reviewEvidencePayloadSchema.safeParse({ status: "ACCEPTED" }).success).toBe(true);
    expect(reviewEvidencePayloadSchema.safeParse({ status: "ACCEPTED", comment: "Conforme" }).success).toBe(true);
  });
});

describe("evidenceReviewService", () => {
  it("lista evidencias paginadas con filtro opcional de periodo", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const requestedUrls: string[] = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      requestedUrls.push(url.replace(API, ""));
      return json(200, {
        data: [sampleEvidence],
        meta: { page: 2, limit: 10, total: 12, totalPages: 2, hasNext: false, hasPrev: true },
      });
    }) as typeof fetch;

    const page = await listBeneficiaryEvidences("ben-1", { page: 2, limit: 10, periodId: "per-1" });
    expect(requestedUrls).toEqual(["/beneficiaries/ben-1/evidences?page=2&limit=10&periodId=per-1"]);
    expect(page.data).toHaveLength(1);
    expect(page.meta.total).toBe(12);
  });

  it("envía PATCH /review con Bearer + CSRF al aceptar o rechazar", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    let sentBody = "";
    let sentHeaders: Headers | null = null;
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      if (url === `${API}/csrf-token`) return json(200, { csrfToken: "csrf-1" });
      if (
        url === `${API}/beneficiaries/ben-1/evidences/${sampleEvidence.id}/review` &&
        init.method === "PATCH"
      ) {
        sentBody = String(init.body);
        sentHeaders = new Headers(init.headers);
        return json(200, {
          ...sampleEvidence,
          status: "REJECTED",
          reviewComment: "Falta firma del tutor",
        });
      }
      return json(404, {});
    }) as typeof fetch;

    const updated = await reviewEvidence("ben-1", sampleEvidence.id, {
      status: "REJECTED",
      comment: "  Falta firma del tutor  ",
    });

    expect(JSON.parse(sentBody)).toEqual({ status: "REJECTED", comment: "Falta firma del tutor" });
    expect(sentHeaders!.get("Authorization")).toBe("Bearer jwt-1");
    expect(sentHeaders!.get("X-CSRF-Token")).toBe("csrf-1");
    expect(updated.status).toBe("REJECTED");
    expect(updated.reviewComment).toBe("Falta firma del tutor");
  });

  it("rechaza antes de llamar a fetch cuando se intenta REJECTED sin comentario", async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as typeof fetch;
    await expect(
      reviewEvidence("ben-1", sampleEvidence.id, { status: "REJECTED", comment: "  " }),
    ).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("descarga archivo binario respetando Content-Disposition", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    expect(filenameFromDisposition('attachment; filename="acta.pdf"', "fallback.pdf")).toBe("acta.pdf");
    expect(filenameFromDisposition("attachment; filename*=UTF-8''soporte%20final.pdf", "fallback.pdf")).toBe(
      "soporte final.pdf",
    );

    const click = vi.fn();
    const fakeAnchor = { href: "", download: "", style: { display: "" }, click };
    vi.stubGlobal("document", {
      createElement: () => fakeAnchor,
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-evidence");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      if (url === `${API}/beneficiaries/ben-1/evidences/${sampleEvidence.id}/file`) {
        return new Response(new Blob(["%PDF"], { type: "application/pdf" }), {
          status: 200,
          headers: { "Content-Disposition": 'attachment; filename="evidence-111.pdf"' },
        });
      }
      return json(404, {});
    }) as typeof fetch;

    const fileName = await downloadBeneficiaryEvidence("ben-1", sampleEvidence);
    expect(fileName).toBe("evidence-111.pdf");
    expect(click).toHaveBeenCalledTimes(1);
    expect(fakeAnchor.download).toBe("evidence-111.pdf");
  });
});
