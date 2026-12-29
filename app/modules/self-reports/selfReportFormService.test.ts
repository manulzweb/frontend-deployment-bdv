import { afterEach, describe, expect, it, vi } from "vitest";
import {
  selfReportFormService,
  toggleQuestionWithDependencies,
  validateFormDraft,
  type BankQuestion,
} from "./selfReportFormService";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const bank: BankQuestion[] = [
  {
    id: "q-17",
    code: "Q17",
    text: "¿Has recibido acompañamiento psicológico?",
    responseType: "BINARY",
    required: true,
    conditionOptionId: null,
    scored: true,
    displayOrder: 1,
    options: [
      { id: "opt-17-yes", label: "Sí", value: "YES", score: 3 },
      { id: "opt-17-no", label: "No", value: "NO", score: 1 },
    ],
  },
  {
    id: "q-18",
    code: "Q18",
    text: "¿Qué tan útil fue?",
    responseType: "INTENSITY",
    required: false,
    conditionOptionId: "opt-17-yes",
    scored: false,
    displayOrder: 2,
    options: [{ id: "opt-18-1", label: "Mucho", value: "HIGH", score: null }],
  },
  {
    id: "q-19",
    code: "Q19",
    text: "Observaciones adicionales",
    responseType: "OPEN_TEXT",
    required: false,
    conditionOptionId: null,
    scored: false,
    displayOrder: 3,
    options: [],
  },
];

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("dependencias condicionales y validación del formulario de autorreporte", () => {
  it("selecciona automáticamente la pregunta padre al marcar una pregunta condicional", () => {
    const result = toggleQuestionWithDependencies(bank, ["q-19"], "q-18", true);
    expect(result.selectedIds).toEqual(["q-17", "q-18", "q-19"]);
    expect(result.autoAddedCodes).toEqual(["Q17"]);
  });

  it("desmarca preguntas dependientes al desmarcar la pregunta padre", () => {
    const result = toggleQuestionWithDependencies(bank, ["q-17", "q-18", "q-19"], "q-17", false);
    expect(result.selectedIds).toEqual(["q-19"]);
    expect(result.autoRemovedCodes).toEqual(["Q18"]);
  });

  it("valida puntajes y bandas de tendencia en orden estrictamente ascendente", () => {
    expect(
      validateFormDraft(bank, ["q-17"], {
        optionScores: [
          { optionId: "opt-17-yes", score: 3 },
          { optionId: "opt-17-no", score: 1 },
        ],
        trendBands: [
          { trend: "ON_ALERT", minimum: 0 },
          { trend: "NEUTRAL", minimum: 1.5 },
          { trend: "POSITIVE", minimum: 2.5 },
          { trend: "VERY_POSITIVE", minimum: 3 },
        ],
      }),
    ).toEqual([]);

    expect(
      validateFormDraft(bank, ["q-17"], {
        optionScores: [
          { optionId: "opt-17-yes", score: 3 },
          { optionId: "opt-17-no", score: 1 },
        ],
        trendBands: [
          { trend: "ON_ALERT", minimum: 2 },
          { trend: "NEUTRAL", minimum: 2 },
        ],
      }).length,
    ).toBeGreaterThan(0);

    expect(
      validateFormDraft(bank, ["q-17"], {
        optionScores: [
          { optionId: "opt-17-yes", score: 3 },
          { optionId: "opt-17-no", score: 0.5 },
        ],
        trendBands: [{ trend: "ON_ALERT", minimum: 1 }],
      })[0],
    ).toContain("puntaje mínimo posible");
  });
});

describe("selfReportFormService", () => {
  it("consulta preguntas, versiones, detalle y publica nueva versión", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const calls: Array<{ method: string; path: string; body?: unknown }> = [];
    const formDetail = {
      id: "form-3",
      version: 3,
      active: true,
      createdAt: "2026-12-29T10:00:00.000Z",
      answerable: true,
      scoringComplete: true,
      trendBands: [
        { trend: "ON_ALERT", minimum: 0 },
        { trend: "POSITIVE", minimum: 2 },
      ],
      questions: bank,
    };

    globalThis.fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      if (url === `${API}/csrf-token`) return json(200, { csrfToken: "csrf-1" });
      const path = url.replace(API, "");
      calls.push({
        method: init.method ?? "GET",
        path,
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      });

      if (path.startsWith("/self-report-questions")) {
        return json(200, {
          data: bank,
          meta: { page: 1, limit: 100, total: 3, totalPages: 1, hasNext: false, hasPrev: false },
        });
      }
      if (path.startsWith("/self-report-forms?")) {
        return json(200, {
          data: [
            {
              id: "form-3",
              version: 3,
              active: true,
              createdAt: "2026-12-29T10:00:00.000Z",
              questionCount: 3,
              answerable: true,
              scoringComplete: true,
            },
          ],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
        });
      }
      if (path === "/self-report-forms/form-3" && (init.method ?? "GET") === "GET") {
        return json(200, formDetail);
      }
      if (path === "/self-report-forms" && init.method === "POST") {
        return json(201, formDetail);
      }
      return json(404, {});
    }) as typeof fetch;

    const questions = await selfReportFormService.listQuestions();
    const forms = await selfReportFormService.listForms({ active: true });
    const detail = await selfReportFormService.getFormById("form-3");
    const published = await selfReportFormService.publishForm({
      questionIds: ["q-17", "q-18"],
    });

    expect(questions.map((q) => q.code)).toEqual(["Q17", "Q18", "Q19"]);
    expect(forms.data[0].active).toBe(true);
    expect(detail.version).toBe(3);
    expect(published.id).toBe("form-3");
    expect(calls[1].path).toBe("/self-report-forms?page=1&limit=20&active=true");
    expect(calls[3]).toEqual({
      method: "POST",
      path: "/self-report-forms",
      body: { questionIds: ["q-17", "q-18"] },
    });
  });
});
