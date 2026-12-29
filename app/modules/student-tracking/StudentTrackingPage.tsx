import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { useUsuario } from "~/features/auth/session";
import { SemesterSelect, useSelectedSemester } from "~/modules/dashboard/SemesterSelect";
import { useLoad } from "~/shared/useLoad";
import { EmptyState, ErrorState, PageHeader, SegmentedControl, Skeleton, Surface } from "~/shared/ui/primitives";
import { loadPeriods } from "~/shell/data";
import { GradesView } from "./GradesView";
import { PromotionView } from "./PromotionView";
import { TRACKING_VIEWS, trackingView, type TrackingView } from "./views";

/** The student's own grades and promotions, read only. The risk history is left out on purpose: see docs/autoreporte/historial-emocional-del-estudiante.md */
export function StudentTrackingPage() {
  const usuario = useUsuario();
  const studentId = usuario?.alcance.tipo === "ESTUDIANTE" ? usuario.alcance.estudianteId : null;
  const [params, setParams] = useSearchParams();
  const view = trackingView(params.get("vista"));
  const periods = useLoad(useCallback(() => loadPeriods(), []), "No se pudieron cargar los semestres.");
  const { period, selectPeriod } = useSelectedSemester(periods.data);
  const selectView = (next: TrackingView) => setParams((current) => {
    const updated = new URLSearchParams(current);
    updated.set("vista", next);
    return updated;
  }, { replace: true, preventScrollReset: true });

  if (!studentId) return null;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <PageHeader title="Mi seguimiento" subtitle="Consulta tus notas y el resultado de cada promoción." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-72">
          <SegmentedControl label="Vista de mi seguimiento" value={view} options={TRACKING_VIEWS} onChange={selectView} />
        </div>
        {view !== "promocion" && !!periods.data?.length && period && (
          <SemesterSelect periods={periods.data} value={period.id} onChange={selectPeriod} />
        )}
      </div>
      {view === "promocion" ? <PromotionView />
        : periods.loading ? <Skeleton className="h-56 rounded-2xl" />
        : periods.error ? <ErrorState message={periods.error} onRetry={periods.retry} />
        : !period ? <Surface><EmptyState title="Aún no hay semestres registrados" /></Surface>
        : <GradesView studentId={studentId} period={period} onSelectPeriod={selectPeriod} />}
    </div>
  );
}
