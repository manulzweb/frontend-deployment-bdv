import { useEffect, useState } from "react";
import { Link } from "react-router";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { riskService } from "~/modules/risk/services/riskService";
import { TREND_LABELS } from "~/modules/risk/utils/risk";
import { daysSince } from "~/modules/students/utils/format";
import { ErrorState, Skeleton } from "~/shared/ui/primitives";
import { cached } from "~/shell/data";
import { priorityCases, type PriorityCase } from "./priorityCaseList";

/** Cases shown in the panel; its link opens the full list. */
const SHOWN = 5;
export const PRIORITY_LIST_PATH = "/beneficiarios?riskLevel=HIGH";
const casePath = (id: string) => `${PRIORITY_LIST_PATH}&ver=${encodeURIComponent(id)}`;

const loadCases = (periodId: string) => cached(`priority-cases:${periodId}`, async () => {
  const [students, alerts] = await Promise.all([
    riskService.listForPeriod(periodId, undefined, undefined, "HIGH"),
    riskService.openAlerts(),
  ]);
  return priorityCases(students, alerts);
});

const daysOf = (item: PriorityCase) => (item.since ? daysSince(item.since) : null);
const trendOf = ({ student }: PriorityCase) => (student.trend ? TREND_LABELS[student.trend] : "—");

/** "Casos prioritarios" of Inicio: who to attend first, why and for how long the alert has been open. */
export function PriorityCases({ periodId }: { periodId?: string }) {
  const usuario = useUsuario();
  const canOpenAlerts = puedeNavegar(usuario, "/alertas");
  const [cases, setCases] = useState<PriorityCase[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!periodId) return;
    let active = true;
    setError("");
    loadCases(periodId).then(
      (loaded) => { if (active) setCases(loaded); },
      (cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "No se pudieron cargar los casos."); },
    );
    return () => { active = false; };
  }, [periodId, attempt]);

  if (!periodId) return <p>No hay un periodo académico para consultar.</p>;
  if (error) return <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />;
  if (!cases) {
    return (
      <div role="status" aria-label="Cargando casos" className="grid gap-2">
        {Array.from({ length: SHOWN }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
      </div>
    );
  }
  if (cases.length === 0) return <p>No hay estudiantes activos en riesgo alto.</p>;

  const shown = cases.slice(0, SHOWN);
  return (
    <>
      <ul className="grid gap-2 sm:hidden">
        {shown.map((item) => {
          const days = daysOf(item);
          return (
            <li key={item.student.beneficiaryId} className="border-b border-line pb-2 last:border-b-0">
              <Link to={casePath(item.student.beneficiaryId)} className="block min-h-11">
                <b className="block text-[14px] text-ink">{item.student.studentName}</b>
                <small>{item.student.iesName}</small>
                <small>{item.reason} · Tendencia: {trendOf(item).toLowerCase()} · {days === null ? "Sin alerta abierta" : `${days} días`}</small>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto sm:block">
        <table className="min-w-[480px]">
          <thead>
            <tr>
              <th scope="col">Estudiante / IES</th>
              <th scope="col">Motivo</th>
              <th scope="col">Tendencia</th>
              <th scope="col" className="w-14">Días</th>
              <th scope="col" className="w-20">Acción</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.student.beneficiaryId} className="border-t border-line">
                <td><b className="text-ink">{item.student.studentName}</b><small>{item.student.iesName}</small></td>
                <td>{item.reason}</td>
                <td className={item.student.trend === "WORSENING" ? "font-semibold text-danger" : ""}>{trendOf(item)}</td>
                <td className="tnum">{daysOf(item) ?? "—"}</td>
                <td>
                  <Link to={casePath(item.student.beneficiaryId)} aria-label={`Revisar a ${item.student.studentName}`}
                    className="font-semibold text-secondary hover:underline">Revisar</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canOpenAlerts && (
        <div className="mt-2 flex justify-end">
          <Link to="/alertas" className="text-xs font-semibold text-secondary hover:underline">
            Gestionar alertas y acciones →
          </Link>
        </div>
      )}
    </>
  );
}
