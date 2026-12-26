import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Respuesta real de `GET /api/v1/beneficiaries` del backend `develop`. */
const beneficiario = {
  id: "sim-ben-demo_active-1", fullName: "Simulated Student Demo_Active 1", documentNumber: "SIM-DEMO_ACTIVE-1",
  email: "sim.demo_active.1@example.com", phone: "+0000000001", originSchool: "Simulated School",
  iesId: "ies-1", programId: "prog-1", currentSemester: 3, admissionDate: "2025-07-15", cohortYear: 2025,
  status: "ACTIVE", statusCause: null, createdAt: "2026-12-15T13:46:51.550Z", updatedAt: "2026-12-15T13:46:51.550Z",
};
const programa = {
  id: "prog-1", iesId: "ies-1", ies: { id: "ies-1", name: "IES" }, name: "Ingeniería", durationSemesters: 10,
  schedule: "DAY", active: true, beneficiaryCount: 4, createdAt: "2026-12-15T13:46:51.550Z", updatedAt: "2026-12-15T13:46:51.550Z",
};

function backend(paginas: unknown[]) {
  const urls: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    urls.push(url.replace(API, ""));
    return json(200, paginas.shift());
  }) as typeof fetch;
  return urls;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("studentService.getAll (GET /api/v1/beneficiaries)", () => {
  it("convierte meta del backend en la paginación de la página", async () => {
    const urls = backend([{ data: [beneficiario], meta: { page: 2, limit: 1, total: 1202, totalPages: 1202, hasNext: true, hasPrev: true } }]);
    vi.resetModules();
    const { studentService } = await import("./studentService");
    const result = await studentService.getAll({ page: 2, limit: 1, status: "ACTIVE", search: "" });
    expect(urls).toEqual(["/beneficiaries?page=2&limit=1&status=ACTIVE"]);
    expect(result.data[0].fullName).toBe("Simulated Student Demo_Active 1");
    expect(result.pagination).toEqual({ page: 2, limit: 1, total: 1202, totalPages: 1202 });
  });

  it("envía la exclusión de activos y la ordenación junto a la página solicitada", async () => {
    const urls = backend([{ data: [{ ...beneficiario, status: "SUSPENDED", statusCause: "DEFERRAL" }], meta: { page: 2, limit: 1, total: 2, totalPages: 2, hasNext: false, hasPrev: true } }]);
    vi.resetModules();
    const { studentService } = await import("./studentService");
    const result = await studentService.getAll({ inactiveOnly: "true", sortBy: "semester", direction: "desc", page: 2, limit: 1 });
    const params = new URL(urls[0], API).searchParams;
    expect(Object.fromEntries(params)).toEqual({ inactiveOnly: "true", sortBy: "semester", direction: "desc", page: "2", limit: "1" });
    expect(result.data[0]).toMatchObject({ status: "SUSPENDED", statusCause: "DEFERRAL" });
  });

  it("admite el contrato anterior sin statusCause y normaliza estados legados", async () => {
    const legacy = {
      id: "legacy-1", fullName: "Legacy Student", documentNumber: "LEG-1",
      email: "legacy@example.com", phone: "+0000000002", originSchool: "School",
      iesId: "ies-1", programId: "prog-1", currentSemester: 2, admissionDate: "2025-07-15", cohortYear: 2025,
      createdAt: "2026-12-15T13:46:51.550Z", updatedAt: "2026-12-15T13:46:51.550Z",
    };
    backend([{
      data: [
        { ...legacy, id: "l-1", status: "ACTIVE" },
        { ...legacy, id: "l-2", status: "DEFERRED" },
        { ...legacy, id: "l-3", status: "BENEFIT_LOST" },
        { ...legacy, id: "l-4", status: "CONDONED" },
      ],
      meta: { page: 1, limit: 20, total: 4, totalPages: 1, hasNext: false, hasPrev: false },
    }]);
    vi.resetModules();
    const { studentService } = await import("./studentService");
    const result = await studentService.getAll({ page: 1, limit: 20 });
    expect(result.data.map(s => [s.status, s.statusCause])).toEqual([
      ["ACTIVE", null],
      ["SUSPENDED", "DEFERRAL"],
      ["WITHDRAWN", "BENEFIT_LOSS"],
      ["GRADUATED", "CONDONATION"],
    ]);
  });

  it("rechaza una respuesta sin meta", async () => {
    backend([{ data: [beneficiario], pagination: { page: 1 } }]);
    vi.resetModules();
    const { studentService } = await import("./studentService");
    await expect(studentService.getAll()).rejects.toMatchObject({ message: "La respuesta de beneficiarios no tiene el formato esperado." });
  });
});

describe("beneficiaryService.programs (GET /api/v1/programs paginado)", () => {
  it("recorre las páginas del catálogo de programas", async () => {
    const urls = backend([
      { data: [programa], meta: { page: 1, limit: 100, total: 2, totalPages: 2, hasNext: true, hasPrev: false } },
      { data: [{ ...programa, id: "prog-2" }], meta: { page: 2, limit: 100, total: 2, totalPages: 2, hasNext: false, hasPrev: true } },
    ]);
    vi.resetModules();
    const { beneficiaryService } = await import("./beneficiaryService");
    const list = await beneficiaryService.programs(new AbortController().signal);
    expect(list.map((p) => p.id)).toEqual(["prog-1", "prog-2"]);
    expect(urls).toEqual(["/programs?limit=100&page=1", "/programs?limit=100&page=2"]);
  });
});
