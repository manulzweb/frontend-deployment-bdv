import { expect, it, vi } from "vitest";
import { getProgramStats } from "./programStatsService";

it("obtiene los cuatro indicadores de programas", async () => {
  const stats = { total: 5, active: 3, inactive: 2, linkedBeneficiaries: 12 };
  const fetch = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ token: "test" }))
    .mockResolvedValueOnce(Response.json(stats));
  await expect(getProgramStats()).resolves.toEqual(stats);
  expect(fetch).toHaveBeenLastCalledWith("http://api.test/api/v1/program-stats", expect.objectContaining({ method: "GET" }));
});
