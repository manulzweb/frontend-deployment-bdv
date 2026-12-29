import { afterEach, describe, expect, it, vi } from "vitest";
import { alertService } from "./alertService";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const sampleAlert = {
  id: "al-1",
  iesId: "ies-1",
  iesName: "Universidad del Norte",
  beneficiaryId: "ben-1",
  studentName: "Valentina Pérez",
  alertType: "RISK_ESCALATION",
  reason: "Riesgo académico alto",
  status: "OPEN" as const,
  createdAt: "2026-12-10T12:00:00.000Z",
  closedAt: null,
  closingReason: null,
};

const sampleAction = {
  id: "act-1",
  alertId: "al-1",
  iesId: "ies-1",
  beneficiaryId: "ben-1",
  studentName: "Valentina Pérez",
  alertType: "RISK_ESCALATION",
  description: "Citar a tutoría académica",
  assigneeId: "u-op-1",
  dueDate: "2026-12-20",
  status: "OPEN" as const,
  overdue: true,
  createdById: "u-admin",
  completedAt: null,
  createdAt: "2026-12-11T10:00:00.000Z",
  updatedAt: "2026-12-11T10:00:00.000Z",
};

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("alertService (BDV-017)", () => {
  it("lista alertas y su historial / acciones por alerta", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      const path = url.replace(API, "");
      urls.push(path);
      if (path.startsWith("/alerts?")) {
        return json(200, {
          data: [sampleAlert],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
        });
      }
      if (path.startsWith("/alerts/al-1/history")) {
        return json(200, {
          data: [
            {
              id: "hist-1",
              riskAssessmentId: "ra-1",
              level: "HIGH",
              reason: "Escalamiento a alto",
              createdAt: "2026-12-10T12:00:00.000Z",
            },
          ],
          meta: { page: 1, limit: 50, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
        });
      }
      if (path.startsWith("/alerts/al-1/actions")) {
        return json(200, {
          data: [sampleAction],
          meta: { page: 1, limit: 50, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
        });
      }
      return json(404, {});
    }) as typeof fetch;

    const alerts = await alertService.listAlerts({ page: 1, limit: 20, status: "OPEN", iesId: "ies-1" });
    const history = await alertService.getAlertHistory("al-1");
    const actions = await alertService.listAlertActions("al-1");

    expect(urls).toEqual([
      "/alerts?page=1&limit=20&status=OPEN&iesId=ies-1",
      "/alerts/al-1/history?page=1&limit=50",
      "/alerts/al-1/actions?page=1&limit=50",
    ]);
    expect(alerts.data[0].studentName).toBe("Valentina Pérez");
    expect(history.data[0].level).toBe("HIGH");
    expect(actions.data[0].overdue).toBe(true);
  });

  it("consulta tablero /alert-actions enviando overdue como string 'true' o 'false'", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      urls.push(url.replace(API, ""));
      return json(200, {
        data: [sampleAction],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
      });
    }) as typeof fetch;

    await alertService.listAllAlertActions({ status: "OPEN", overdue: "true", iesId: "ies-1" });
    await alertService.listAllAlertActions({ status: "CLOSED", overdue: "false" });

    expect(urls).toEqual([
      "/alert-actions?page=1&limit=20&status=OPEN&overdue=true&iesId=ies-1",
      "/alert-actions?page=1&limit=20&status=CLOSED&overdue=false",
    ]);
  });

  it("cierra una alerta con reason obligatorio en HTTP 200", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    let bodySent = "";
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      if (url === `${API}/csrf-token`) return json(200, { csrfToken: "csrf-1" });
      if (url === `${API}/alerts/al-1/close` && init.method === "POST") {
        bodySent = String(init.body);
        return json(200, {
          ...sampleAlert,
          status: "CLOSED",
          closedAt: "2026-12-29T10:00:00.000Z",
          closingReason: "Tutoría completada y nivel estabilizado",
        });
      }
      return json(404, {});
    }) as typeof fetch;

    await expect(alertService.closeAlert("al-1", { reason: "   " })).rejects.toThrow();

    const closed = await alertService.closeAlert("al-1", {
      reason: "  Tutoría completada y nivel estabilizado  ",
    });
    expect(JSON.parse(bodySent)).toEqual({ reason: "Tutoría completada y nivel estabilizado" });
    expect(closed.status).toBe("CLOSED");
  });

  it("crea, edita, completa y reabre acciones de seguimiento", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const calls: Array<{ method: string; path: string; body: unknown }> = [];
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
      if (path === "/alerts/al-1/actions" && init.method === "POST") {
        return json(201, sampleAction);
      }
      if (path === "/alerts/al-1/actions/act-1" && init.method === "PATCH") {
        const patch = JSON.parse(String(init.body));
        return json(200, {
          ...sampleAction,
          ...patch,
          completedAt: patch.status === "CLOSED" ? "2026-12-29T10:05:00.000Z" : null,
        });
      }
      return json(404, {});
    }) as typeof fetch;

    const created = await alertService.createAlertAction("al-1", {
      description: "Citar a tutoría académica",
      assigneeId: "u-op-1",
      dueDate: "2026-12-20",
    });
    expect(created.id).toBe("act-1");

    const completed = await alertService.updateAlertAction("al-1", "act-1", { status: "CLOSED" });
    expect(completed.status).toBe("CLOSED");

    const reopened = await alertService.updateAlertAction("al-1", "act-1", {
      status: "OPEN",
      dueDate: null,
    });
    expect(reopened.status).toBe("OPEN");
    expect(reopened.completedAt).toBeNull();

    expect(calls).toEqual([
      {
        method: "POST",
        path: "/alerts/al-1/actions",
        body: { description: "Citar a tutoría académica", assigneeId: "u-op-1", dueDate: "2026-12-20" },
      },
      {
        method: "PATCH",
        path: "/alerts/al-1/actions/act-1",
        body: { status: "CLOSED" },
      },
      {
        method: "PATCH",
        path: "/alerts/al-1/actions/act-1",
        body: { status: "OPEN", dueDate: null },
      },
    ]);
  });

  it("busca la alerta abierta por autorreporte faltante de un estudiante", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const missing = { ...sampleAlert, id: "al-9", alertType: "SELF_REPORT_MISSING" };
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/auth/refresh")) return json(200, { token: "jwt-1" });
      urls.push(url.pathname + url.search);
      const page = Number(url.searchParams.get("page"));
      return json(200, {
        data: page === 1 ? [sampleAlert, { ...missing, id: "al-8", beneficiaryId: "ben-2" }] : [missing],
        meta: { page, limit: 100, total: 3, totalPages: 2, hasNext: page === 1, hasPrev: page > 1 },
      });
    }) as typeof fetch;
    expect((await alertService.missingSelfReportAlert("ben-1", "ies-9"))?.id).toBe("al-9");
    expect(await alertService.missingSelfReportAlert("ben-3", "ies-9")).toBeNull();
    expect(urls).toEqual([1, 2].map((page) => `/api/v1/alerts?page=${page}&limit=100&status=OPEN&iesId=ies-9`));
  });
});
