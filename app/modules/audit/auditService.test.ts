import { expect, it, vi } from "vitest";
import { listAuditEntries, listSearchableEntries, matchesName, reasonLabel, SEARCH_LIMIT } from "./auditService";

it("consulta la página solicitada y codifica los filtros de la bitácora", async () => {
  const page = { data: [], meta: { page: 2, limit: 10, total: 10, totalPages: 1, hasPrev: true, hasNext: false } };
  const fetch = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ token: "test" }))
    .mockResolvedValueOnce(Response.json(page));
  await expect(listAuditEntries({ page: 2, limit: 10, entity: "a & b", action: "CREATE", iesId: "" })).resolves.toEqual(page);
  expect(fetch).toHaveBeenLastCalledWith("http://api.test/api/v1/audit-entries?page=2&limit=10&entity=a+%26+b&action=CREATE", expect.objectContaining({ method: "GET" }));
});

it("reúne las páginas de la búsqueda por nombre y se detiene en el límite", async () => {
  const entry = {
    id: "a-1", userId: "u-1", userRole: "ADMIN", entity: "ies", entityId: "e-1", createdAt: "2026-12-18T14:00:00Z",
    action: "UPDATE", iesId: null, studentId: null, reason: null, sourceIp: null, oldValue: null, newValue: null,
  };
  const respond = (total: number) => async (input: RequestInfo | URL) => {
    const page = Number(new URL(String(input)).searchParams.get("page"));
    const totalPages = Math.ceil(total / 100);
    const data = Array.from({ length: Math.min(100, total - (page - 1) * 100) }, () => entry);
    return Response.json({ data, meta: { page, limit: 100, total, totalPages, hasPrev: page > 1, hasNext: page < totalPages } });
  };
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(respond(150));
  const all = await listSearchableEntries({ page: 1, limit: 20, action: "UPDATE" });
  expect([all.data.length, all.total]).toEqual([150, 150]);
  expect(String(fetch.mock.lastCall?.[0])).toContain("page=2&limit=100&action=UPDATE");

  fetch.mockImplementation(respond(5000));
  const capped = await listSearchableEntries({ page: 1, limit: 20 });
  expect([capped.data.length, capped.total]).toEqual([SEARCH_LIMIT, 5000]);
});

it("compara nombres sin mayúsculas ni tildes", () => {
  expect(matchesName("Andrés Jiménez", " andres ji")).toBe(true);
  expect(matchesName("Universidad Simón Bolívar", "BOLÍVAR")).toBe(true);
  expect(matchesName("Andrés Jiménez", "Daniela")).toBe(false);
});

it("traduce los motivos que escribe el backend y deja los de los usuarios como están", () => {
  expect(reasonLabel("First activity execution recorded.")).toBe("Se registró la primera actividad ejecutada del plan.");
  expect(reasonLabel("Faltan soportes")).toBe("Faltan soportes");
  expect(reasonLabel("  ", "Sin motivo registrado")).toBe("Sin motivo registrado");
});

it("admite páginas con descargas de reportes y evidencias", async () => {
  const data = ["REPORT_DOWNLOAD", "EVIDENCE_DOWNLOAD"].map(action => ({
    id: action, userId: "u", userRole: "ADMIN", entity: "file", entityId: "f", createdAt: "2026-12-22T14:00:00Z",
    action, iesId: null, studentId: null, reason: null, sourceIp: null, oldValue: null, newValue: null,
  }));
  const page = { data, meta: { page: 1, limit: 10, total: 2, totalPages: 1, hasPrev: false, hasNext: false } };
  vi.spyOn(globalThis, "fetch").mockImplementation(async url =>
    Response.json(String(url).endsWith("/auth/refresh") ? { token: "test" } : page));
  await expect(listAuditEntries({ page: 1, limit: 10 })).resolves.toEqual(page);
});
