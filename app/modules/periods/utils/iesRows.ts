import type { Institution } from "~/modules/institutions/types/institution.types";
import type { AcademicPeriod, PeriodIesConfig } from "../types/period.types";

/** One row of the per-IES table: every institution, with its settings when the period has them. */
export interface IesRow {
  iesId: string;
  name: string;
  config: PeriodIesConfig | null;
}

export interface IesRowActions {
  canRequest: boolean;
  canApprove: boolean;
  canReject: boolean;
}

/**
 * Crosses every institution with its period settings. The backend only lists IES that already
 * have settings in the period, so an IES without them still gets a row: its closure can be requested.
 */
export function buildIesRows(
  institutions: Institution[],
  configs: PeriodIesConfig[],
  pendingOnly: boolean,
): IesRow[] {
  const configByIes = new Map(configs.map((config) => [config.iesId, config]));
  const rows = institutions.map((ies) => ({
    iesId: ies.id,
    name: ies.name,
    config: configByIes.get(ies.id) ?? null,
  }));
  const visible = pendingOnly ? rows.filter((row) => hasPendingClosure(row.config)) : rows;
  return visible.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Closure actions only exist while the period is open; a pending request is what approve and reject act on. */
export function getIesRowActions(period: AcademicPeriod | null, config: PeriodIesConfig | null): IesRowActions {
  const isOpen = period?.status === "OPEN";
  const pending = hasPendingClosure(config);
  return {
    canRequest: isOpen && !config?.closed && !config?.closureRequestedAt,
    canApprove: isOpen && pending,
    canReject: isOpen && pending,
  };
}

function hasPendingClosure(config: PeriodIesConfig | null): boolean {
  return Boolean(config?.closureRequestedAt) && !config?.closed;
}
