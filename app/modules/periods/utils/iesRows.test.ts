import { describe, expect, it } from "vitest";
import type { Institution } from "~/modules/institutions/types/institution.types";
import type { AcademicPeriod, PeriodIesConfig } from "../types/period.types";
import { buildIesRows, getIesRowActions } from "./iesRows";

const ies = (id: string, name: string) =>
  ({ id, name, taxId: "900", contactInfo: {}, status: "ACTIVE", createdAt: "", updatedAt: "" }) as Institution;

const config = (iesId: string, overrides: Partial<PeriodIesConfig> = {}) =>
  ({
    id: `cfg-${iesId}`, periodId: "p1", iesId, extendedDeadline: null, extensionReason: null,
    closed: false, closedAt: null, closingReason: null, closureRequestedAt: null,
    closureRequestedById: null, closureRequestReason: null, createdAt: "", updatedAt: "",
    ...overrides,
  }) as PeriodIesConfig;

const period = (status: AcademicPeriod["status"]) => ({ status }) as AcademicPeriod;

describe("buildIesRows", () => {
  const institutions = [ies("b", "Universidad B"), ies("a", "Universidad A"), ies("c", "Universidad C")];

  it("gives every institution a row, even without period settings, sorted by name", () => {
    const rows = buildIesRows(institutions, [config("c")], false);

    expect(rows.map((row) => row.name)).toEqual(["Universidad A", "Universidad B", "Universidad C"]);
    expect(rows.map((row) => row.config?.iesId ?? null)).toEqual([null, null, "c"]);
  });

  it("keeps only pending closure requests when pendingOnly is set", () => {
    const configs = [config("a", { closureRequestedAt: "2026-12-01T00:00:00.000Z" }), config("b")];

    const rows = buildIesRows(institutions, configs, true);

    expect(rows.map((row) => row.iesId)).toEqual(["a"]);
  });

  it("ignores settings whose IES is not among the institutions", () => {
    expect(buildIesRows([ies("a", "Universidad A")], [config("zz")], false)).toEqual([
      { iesId: "a", name: "Universidad A", config: null },
    ]);
  });
});

describe("getIesRowActions", () => {
  const pending = config("a", { closureRequestedAt: "2026-12-01T00:00:00.000Z" });

  it("offers a closure request on every row of an open period, including IES without settings", () => {
    expect(getIesRowActions(period("OPEN"), null)).toEqual({ canRequest: true, canApprove: false, canReject: false });
  });

  it("offers approve and reject for a pending request only while the period is open", () => {
    expect(getIesRowActions(period("OPEN"), pending)).toEqual({ canRequest: false, canApprove: true, canReject: true });
    expect(getIesRowActions(period("CLOSED"), pending)).toEqual({ canRequest: false, canApprove: false, canReject: false });
  });

  it("offers nothing on a closed period", () => {
    expect(getIesRowActions(period("CLOSED"), null)).toEqual({ canRequest: false, canApprove: false, canReject: false });
  });
});
