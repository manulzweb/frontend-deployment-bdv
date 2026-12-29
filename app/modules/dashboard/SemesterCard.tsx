import { CalendarClock } from "lucide-react";
import { useEffect, useState } from "react";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { formatDisplayDate, toDateInputValue } from "~/modules/periods/utils/date";

type Semester = Pick<AcademicPeriod, "code" | "status" | "startDate" | "endDate">;

function todayInBogota() {
  return toDateInputValue(new Date().toISOString());
}

/** `current` is false when the user chose a semester other than the one in progress. */
export function SemesterCard({ period, error, current = true }: { period: Semester | null; error?: string; current?: boolean }) {
  const [today, setToday] = useState(todayInBogota);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayInBogota()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const scheduled = period?.status === "SCHEDULED";
  const closed = period?.status === "CLOSED";
  const date = toDateInputValue(scheduled ? period.startDate : period?.endDate);
  const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  const start = toDateInputValue(period?.startDate);
  const duration = (Date.parse(date) - Date.parse(start)) / 86_400_000;
  const remaining = Math.max(0, Math.min(days, duration));
  const title = scheduled ? "Próximo semestre" : closed ? "Semestre cerrado" : current ? "Semestre actual" : "Semestre abierto";
  const badge = !date || scheduled || closed ? null
    : days < 0 ? "Semestre terminado"
    : days === 0 ? "Cierra hoy"
    : days === 1 ? "Cierra mañana"
    : `Faltan ${days} días`;

  return (
    <div className="dashboard-kpi-card dashboard-semester">
      <div className="dashboard-kpi-top">
        <span className="dashboard-kpi-icon"><CalendarClock size={19} aria-hidden /></span>
        {badge && <span className="dashboard-kpi-badge">{badge}</span>}
      </div>
      <span className="dashboard-kpi-copy">
        <span>{title}</span>
        <strong data-empty={!period}>{period?.code ?? (error ? "Sin datos" : "Sin semestre")}</strong>
        <small>
          {!period ? (error ? "Error al consultar el periodo" : "No hay periodos registrados")
            : !date ? "Fecha por definir"
            : `${scheduled ? "Inicio" : days < 0 ? "Terminó" : "Cierre"} el ${formatDisplayDate(date)}`}
          {period?.status === "OPEN" && duration > 0 && (
            <span
              className="dashboard-semester-progress"
              role="progressbar"
              aria-label="Días restantes del semestre"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={remaining}
              aria-valuetext={`${remaining} de ${duration} días restantes`}
            >
              <span style={{ width: `${remaining / duration * 100}%` }} />
            </span>
          )}
        </small>
      </span>
    </div>
  );
}
