import { describe, expect, it } from "vitest";
import type { AcademicPeriod, PeriodStatus } from "~/modules/periods/types/period.types";
import { periodYear, planPeriod } from "./period";

const period = (code: string, status: PeriodStatus, startDate: string, endDate: string): AcademicPeriod => ({
  id: code, code, status, startDate, endDate, gradeDeadline: endDate, gradeCutoffWindows: [], selfReportWindows: [], createdAt: "", updatedAt: "",
});
const now = new Date("2026-10-01T12:00:00Z");
const past = period("2026-1", "CLOSED", "2026-01-15", "2026-06-15");
const open = period("2026-2", "OPEN", "2026-07-15", "2026-12-15");
const next = period("2027-1", "SCHEDULED", "2027-01-15", "2027-06-15");

describe("planPeriod", () => {
  it("takes the open period", () => {
    expect(planPeriod([next, past, open], now)?.code).toBe("2026-2");
  });

  it("takes the next scheduled period when none is open", () => {
    expect(planPeriod([next, past], now)?.code).toBe("2027-1");
  });

  it("never takes a period that went by", () => {
    expect(planPeriod([past, period("2025-2", "SCHEDULED", "2025-07-15", "2025-12-15")], now)).toBeUndefined();
  });
});

describe("periodYear", () => {
  it("reads the year from the code, else from the start date", () => {
    expect(periodYear(open)).toBe(2026);
    expect(periodYear({ ...open, code: "Segundo" })).toBe(2026);
  });
});
