import { describe, expect, it, vi } from "vitest";
import { notifyDataChanged } from "~/shell/data";
import { httpClient } from "~/shared/api/httpClient";
import { loadCachedDashboardAnalytics } from "./dashboardService";

describe("dashboard analytics cache", () => {
  it("shares requests for the same filters and refreshes on demand", async () => {
    const analytics = {
      beneficiaries: { total: 0, active: 0, byStatus: {} },
      tracking: {
        total: 0, closed: 0, pending: 0, completionPct: 0,
        normalizedGrade: null, attendancePct: null, passed: 0, atRisk: 0, failed: 0,
      },
      risk: { high: 0, withoutData: 0, byLevel: {}, byDimension: {} },
      plans: { total: 0, inProgress: 0, pendingReview: 0 },
      byInstitution: [],
      byProgram: [],
    };
    const get = vi.spyOn(httpClient, "get").mockResolvedValue(analytics);
    const filters = { iesId: "ies-1", periodId: "period-1" };

    const [first, second] = await Promise.all([
      loadCachedDashboardAnalytics(filters),
      loadCachedDashboardAnalytics(filters),
    ]);
    expect(first).toEqual(analytics);
    expect(second).toBe(first);
    expect(get).toHaveBeenCalledTimes(1);

    await loadCachedDashboardAnalytics(filters);
    expect(get).toHaveBeenCalledTimes(1);

    await loadCachedDashboardAnalytics(filters, true);
    expect(get).toHaveBeenCalledTimes(2);

    await loadCachedDashboardAnalytics({ ...filters, periodId: "period-2" });
    expect(get).toHaveBeenCalledTimes(3);

    notifyDataChanged();
    await loadCachedDashboardAnalytics(filters);
    expect(get).toHaveBeenCalledTimes(4);
  });
});
