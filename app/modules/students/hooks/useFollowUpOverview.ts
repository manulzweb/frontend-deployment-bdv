import { useCallback, useEffect, useState } from "react";
import { useUsuario } from "~/features/auth/session";
import type { Permiso } from "~/features/auth/schemas";
import { planService, type CondonationPlan } from "~/modules/condonation-plans/services/planService";
import { trackingRecordService, type TrackingRow } from "~/modules/follow-ups/services/trackingRecordService";
import { riskService, type StudentRisk } from "~/modules/risk/services/riskService";
import { currentPeriod, loadPeriods } from "~/shell/data";
import { byBeneficiary, plansByBeneficiary } from "../utils/followUpOverview";

/** Rows of the current period by beneficiary. */
export type OverviewSource<T> = { status: "loading" } | { status: "error" } | { status: "ready"; rows: Map<string, T> };

type Loader<T> = (periodId: string, iesId: string | undefined, signal: AbortSignal) => Promise<Map<string, T>>;

const loadTracking: Loader<TrackingRow> = async (periodId, iesId, signal) =>
  byBeneficiary(await trackingRecordService.listForPeriod(periodId, iesId, signal));
const loadRisk: Loader<StudentRisk> = async (periodId, iesId, signal) =>
  byBeneficiary(await riskService.listForPeriod(periodId, iesId, signal));
const loadPlans: Loader<CondonationPlan> = async (periodId, iesId, signal) =>
  plansByBeneficiary(await planService.all({ periodId, iesId }, signal));

function useSource<T>(load: Loader<T>, iesId: string, enabled: boolean, paused: boolean, revision: number): OverviewSource<T> {
  const [state, setState] = useState<{ iesId: string; source: OverviewSource<T> } | null>(null);
  const loaded = state?.iesId === iesId;

  useEffect(() => {
    if (!enabled || (paused && loaded)) return;
    const controller = new AbortController();
    loadPeriods()
      .then((periods) => {
        const period = currentPeriod(periods);
        return period ? load(period.id, iesId || undefined, controller.signal) : new Map<string, T>();
      })
      .then(
        (rows) => { if (!controller.signal.aborted) setState({ iesId, source: { status: "ready", rows } }); },
        () => { if (!controller.signal.aborted) setState({ iesId, source: { status: "error" } }); },
      );
    return () => controller.abort();
    // `loaded` is only read when the pause starts or ends: as a dependency it would load twice.
  }, [load, iesId, enabled, paused, revision]);

  // Rows of another institution would read as "no record", so they are dropped when the filter changes.
  return state && loaded ? state.source : { status: "loading" };
}

/** What the role may read; a source it cannot read is neither shown nor offered as a filter. */
export function useOverviewAccess() {
  const usuario = useUsuario();
  const can = (...permissions: Permiso[]) => permissions.some((permission) => usuario?.permisos.includes(permission));
  return {
    tracking: can("ficha:registrar", "ficha:revisar", "reportes:ver"),
    risk: can("estudiantes:consultar"),
    plans: can("plan:editar", "plan:aprobar", "plan:actividades:registrar"),
  };
}

/**
 * Academic record, risk and condonation plan of the beneficiaries in the current period. Each source
 * is one list request joined by beneficiary, not one per row (the API rate-limits bursts), and only
 * the ones in `needs` are read. `paused` keeps what is loaded and reads it again when it ends.
 */
export function useFollowUpOverview(iesId: string, needs: { tracking: boolean; risk: boolean; plans: boolean }, paused: boolean) {
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  return {
    tracking: useSource(loadTracking, iesId, needs.tracking, paused, revision),
    risk: useSource(loadRisk, iesId, needs.risk, paused, revision),
    plans: useSource(loadPlans, iesId, needs.plans, paused, revision),
    reload,
  };
}
