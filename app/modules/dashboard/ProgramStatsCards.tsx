import { useEffect, useState } from "react";
import { getProgramStats, type ProgramStats } from "./programStatsService";

const labels = {
  total: "Programas en total",
  active: "Programas activos",
  inactive: "Programas inactivos",
  linkedBeneficiaries: "Beneficiarios vinculados",
} satisfies Record<keyof ProgramStats, string>;

export function ProgramStatsCards() {
  const [stats, setStats] = useState<ProgramStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getProgramStats(controller.signal).then(
      data => { if (!controller.signal.aborted) setStats(data); },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, []);

  if (failed) return <p role="alert" className="mt-5 rounded-panel border border-line bg-surface p-4">No se pudieron cargar los indicadores de programas.</p>;
  if (!stats) return <p role="status" className="mt-5 text-muted">Cargando indicadores de programas…</p>;
  return (
    <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {(Object.keys(labels) as (keyof ProgramStats)[]).map(key => (
        <div key={key} className="rounded-panel border border-line bg-surface p-4">
          <dt className="text-sm text-muted">{labels[key]}</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums text-ink">{stats[key].toLocaleString("es-CO")}</dd>
        </div>
      ))}
    </dl>
  );
}
