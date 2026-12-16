import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { programService } from "./programService";

const program = {
  id: "prog-1",
  iesId: "ies-1",
  ies: { id: "ies-1", name: "Universidad Demo" },
  name: "Derecho",
  durationSemesters: 10,
  schedule: "DAY",
  active: true,
  beneficiaryCount: 3,
  createdAt: "2026-12-14T10:00:00.000Z",
  updatedAt: "2026-12-14T10:00:00.000Z",
} as const;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("programService", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();

      if (url.endsWith("/auth/refresh")) return jsonResponse({ token: "jwt" });
      if (url.endsWith("/csrf-token")) return jsonResponse({ csrfToken: "csrf" });
      if (method === "GET" && url.includes("/programs?")) {
        return jsonResponse({
          data: [program],
          meta: { page: 1, limit: 100, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
        });
      }
      if (method === "GET" && url.includes("/program-stats")) {
        return jsonResponse({ total: 2, active: 1, inactive: 1, linkedBeneficiaries: 3 });
      }
      if (method === "POST" && url.endsWith("/programs")) {
        return jsonResponse(program, 201);
      }
      if (method === "PATCH" && url.endsWith("/programs/prog-1/status")) {
        return jsonResponse({ ...program, active: false });
      }
      if (method === "PATCH" && url.endsWith("/programs/prog-1")) {
        return jsonResponse({ ...program, name: "Derecho diurno" });
      }
      return jsonResponse({ message: "Not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("lists programs with the institution and filters as query params", async () => {
    const response = await programService.getAll({
      iesId: "ies-1",
      search: "  Derecho ",
      active: true,
      schedule: "DAY",
    });

    expect(response.data).toHaveLength(1);
    expect(response.meta.total).toBe(1);

    const call = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("/programs?"),
    );
    expect(call).toBeDefined();
    const url = new URL(String(call![0]));
    expect(url.pathname).toBe("/api/v1/programs");
    expect(url.searchParams.get("iesId")).toBe("ies-1");
    expect(url.searchParams.get("search")).toBe("Derecho");
    expect(url.searchParams.get("active")).toBe("true");
    expect(url.searchParams.get("schedule")).toBe("DAY");
    expect(url.searchParams.get("limit")).toBe("100");
  });

  it("creates a program with a JSON body", async () => {
    const created = await programService.create({
      iesId: "ies-1",
      name: "Derecho",
      durationSemesters: 10,
      schedule: "DAY",
    });

    expect(created.id).toBe("prog-1");
    const call = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/programs") &&
        (init?.method ?? "GET").toUpperCase() === "POST",
    );
    expect(call).toBeDefined();
    expect(JSON.parse(String(call![1]?.body))).toEqual({
      iesId: "ies-1",
      name: "Derecho",
      durationSemesters: 10,
      schedule: "DAY",
    });
  });

  it("updates and changes the status of a program", async () => {
    const updated = await programService.update("prog-1", {
      name: "Derecho diurno",
      reason: "Ajuste de nombre",
    });
    expect(updated.name).toBe("Derecho diurno");

    const status = await programService.updateStatus("prog-1", {
      active: false,
      reason: "Sin demanda",
    });
    expect(status.active).toBe(false);

    const statusCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/programs/prog-1/status"),
    );
    expect(statusCall).toBeDefined();
    expect(statusCall![1]?.method).toBe("PATCH");
    expect(JSON.parse(String(statusCall![1]?.body))).toEqual({
      active: false,
      reason: "Sin demanda",
    });
  });

  it("asks the backend for one page with the page size", async () => {
    await programService.getAll({ iesId: "ies-1", page: 2, limit: 10 });
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/programs?"));
    const url = new URL(String(call![0]));
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(url.searchParams.has("active")).toBe(false);
  });

  it("gets the stats of one IES", async () => {
    const stats = await programService.getStats("ies-1");
    expect(stats.total).toBe(2);
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/program-stats"));
    expect(new URL(String(call![0])).searchParams.get("iesId")).toBe("ies-1");
  });
});
