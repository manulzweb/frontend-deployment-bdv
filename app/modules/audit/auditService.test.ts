import { expect, it, vi } from "vitest";
import { listAuditEntries } from "./auditService";

it("consulta la página solicitada y codifica los filtros de la bitácora", async () => {
  const page = { data: [], meta: { page: 2, limit: 10, total: 10, totalPages: 1, hasPrev: true, hasNext: false } };
  const fetch = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ token: "test" }))
    .mockResolvedValueOnce(Response.json(page));
  await expect(listAuditEntries({ page: 2, limit: 10, entity: "a & b", action: "CREATE", iesId: "" })).resolves.toEqual(page);
  expect(fetch).toHaveBeenLastCalledWith("http://api.test/api/v1/audit-entries?page=2&limit=10&entity=a+%26+b&action=CREATE", expect.objectContaining({ method: "GET" }));
});
