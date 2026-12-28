import { describe, expect, it } from "vitest";
import { byBeneficiary, pageByOverview, plansByBeneficiary, type OverviewRows } from "./followUpOverview";

describe("followUpOverview", () => {
  it("keeps the first row of each beneficiary", () => {
    const index = byBeneficiary([{ beneficiaryId: "a", n: 1 }, { beneficiaryId: "a", n: 2 }, { beneficiaryId: "b", n: 3 }]);
    expect(index.get("a")?.n).toBe(1);
    expect(index.get("b")?.n).toBe(3);
  });

  const students = ["a", "b", "c", "d"].map((id) => ({ id }));
  const rows: OverviewRows = {
    tracking: new Map([["a", { academicStatus: "FAILED" }], ["b", { academicStatus: "PASSED" }]]),
    risk: new Map([["a", { level: "HIGH" }], ["b", { level: "LOW" }], ["c", { level: "HIGH" }], ["d", { level: "NO_DATA" }]]),
    plans: new Map([["a", { status: "REJECTED" }], ["c", { status: "REJECTED" }]]),
  };
  const none = { riskLevel: "", academicStatus: "", planStatus: "" } as const;
  const ids = (filters: Partial<Parameters<typeof pageByOverview>[2]>) =>
    pageByOverview(students, rows, { ...none, ...filters }, 1, 20).data.map(({ id }) => id).join("");

  it("filters by each column, including students without data", () => {
    expect(ids({})).toBe("abcd");
    expect(ids({ riskLevel: "NO_DATA" })).toBe("d");
    expect(ids({ academicStatus: "FAILED" })).toBe("a");
    expect(ids({ academicStatus: "NONE" })).toBe("cd");
    expect(ids({ planStatus: "REJECTED" })).toBe("ac");
    expect(ids({ planStatus: "NONE" })).toBe("bd");
  });

  it("combines the filters and clamps the page", () => {
    expect(ids({ riskLevel: "HIGH", planStatus: "REJECTED", academicStatus: "NONE" })).toBe("c");
    expect(pageByOverview(students, rows, { ...none, riskLevel: "HIGH" }, 9, 1)).toEqual({
      data: [{ id: "c" }], pagination: { page: 2, limit: 1, total: 2, totalPages: 2 },
    });
  });

  it("prefers a plan in force over a newer annulled one", () => {
    const index = plansByBeneficiary([
      { beneficiaryId: "a", status: "ANNULLED" },
      { beneficiaryId: "a", status: "IN_PROGRESS" },
      { beneficiaryId: "a", status: "COMPLETED" },
      { beneficiaryId: "b", status: "ANNULLED" },
    ]);
    expect(index.get("a")?.status).toBe("IN_PROGRESS");
    expect(index.get("b")?.status).toBe("ANNULLED");
  });
});
