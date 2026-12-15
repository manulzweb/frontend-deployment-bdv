import { Building2, CalendarPlus, Edit, Lock, Play, RotateCcw } from "lucide-react";
import type { AcademicPeriod, DateWindow } from "../types/period.types";
import { formatDisplayDate } from "../utils/date";
import { PeriodStatusBadge } from "./PeriodStatusBadge";

function WindowsCell({ windows, label }: { windows: DateWindow[]; label: (index: number) => string }) {
  if (windows.length === 0) return <span>—</span>;
  const sorted = [...windows].sort((a, b) => (a.cutoffOrder ?? 0) - (b.cutoffOrder ?? 0));
  return (
    <ul className="space-y-0.5">
      {sorted.map((w, i) => (
        <li key={`${w.startDate}-${i}`}>
          <span className="font-medium text-ink">{w.name || label(i)}:</span>{" "}
          {formatDisplayDate(w.startDate)} – {formatDisplayDate(w.endDate)}
        </li>
      ))}
    </ul>
  );
}

interface PeriodTableProps {
  periods: AcademicPeriod[];
  isLoading: boolean;
  busyPeriodId: string | null;
  onEdit: (period: AcademicPeriod) => void;
  onOpenPeriod: (period: AcademicPeriod) => void;
  onClosePeriod: (period: AcademicPeriod) => void;
  onExtendDeadline: (period: AcademicPeriod) => void;
  onReopenPeriod: (period: AcademicPeriod) => void;
  onManageIes: (period: AcademicPeriod) => void;
}

export function PeriodTable({
  periods,
  isLoading,
  busyPeriodId,
  onEdit,
  onOpenPeriod,
  onClosePeriod,
  onExtendDeadline,
  onReopenPeriod,
  onManageIes,
}: PeriodTableProps) {
  if (isLoading && periods.length === 0) {
    return (
      <div role="status" className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
        Cargando periodos académicos...
      </div>
    );
  }

  if (!isLoading && periods.length === 0) {
    return (
      <div role="status" className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
        No se encontraron periodos con los filtros actuales.
      </div>
    );
  }

  return (
    <div
      aria-busy={isLoading}
      className="overflow-x-auto rounded-panel border border-line bg-surface"
    >
      <table aria-label="Periodos académicos" className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-primary-soft/50 text-xs font-semibold uppercase tracking-wider text-muted">
            <th scope="col" className="px-5 py-3.5">Código</th>
            <th scope="col" className="px-5 py-3.5">Vigencia</th>
            <th scope="col" className="px-5 py-3.5">Ventanas de cortes</th>
            <th scope="col" className="px-5 py-3.5">Autorreportes</th>
            <th scope="col" className="px-5 py-3.5">Límite de notas</th>
            <th scope="col" className="px-5 py-3.5">Estado</th>
            <th scope="col" className="px-5 py-3.5 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {periods.map((period) => {
            const isBusy = busyPeriodId === period.id;

            return (
              <tr
                key={period.id}
                className={`hover:bg-primary-soft/30 motion-safe:transition-opacity motion-safe:duration-150 ease-out ${isLoading ? "opacity-60" : ""}`}
              >
                <td className="px-5 py-3.5 font-medium text-ink">
                  {period.code}
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                  {formatDisplayDate(period.startDate)} –{" "}
                  {formatDisplayDate(period.endDate)}
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                  <WindowsCell windows={period.gradeCutoffWindows} label={(i) => `Corte ${i + 1}`} />
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                  <WindowsCell windows={period.selfReportWindows} label={(i) => `Ventana ${i + 1}`} />
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                  {formatDisplayDate(period.gradeDeadline)}
                </td>
                <td className="px-5 py-3.5 [&>span.rounded-full]:text-ink">
                  <PeriodStatusBadge status={period.status} />
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onManageIes(period)}
                      title="Ver configuración por IES"
                      className="inline-flex items-center gap-1.5 rounded-control border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft disabled:opacity-50"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      IES
                    </button>

                    {period.status === "SCHEDULED" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onOpenPeriod(period)}
                        title="Abrir periodo"
                        className="inline-flex items-center gap-1.5 rounded-control bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {isBusy ? "Abriendo..." : "Abrir"}
                      </button>
                    )}

                    {period.status === "OPEN" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onClosePeriod(period)}
                        title="Cerrar periodo"
                        className="inline-flex items-center gap-1.5 rounded-control border border-risk-high/40 px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-risk-high/10 disabled:opacity-50"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        {isBusy ? "Cerrando..." : "Cerrar"}
                      </button>
                    )}

                    {period.status !== "CLOSED" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onExtendDeadline(period)}
                          title="Ampliar plazo por IES"
                          className="inline-flex items-center gap-1.5 rounded-control border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft disabled:opacity-50"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          Ampliar plazo
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onEdit(period)}
                          title="Editar periodo"
                          className="inline-flex items-center gap-1.5 rounded-control bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          Editar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onReopenPeriod(period)}
                        title="Reabrir periodo"
                        className="inline-flex items-center gap-1.5 rounded-control bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reabrir
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
