import type { ReactNode } from "react";
import { Check, Users } from "lucide-react";
import { formatNumber } from "../utils/format";

interface StatCardProps {
  label: string;
  value: number | null;
  icon: ReactNode;
  iconClassName: string;
}

function StatCard({ label, value, icon, iconClassName }: StatCardProps) {
  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-line bg-surface px-4 py-3.5">
      <span className={`grid size-10 flex-none place-items-center rounded-[10px] ${iconClassName}`}>{icon}</span>
      <div>
        <p className="text-[10px] font-bold tracking-[0.04em] text-muted">{label}</p>
        <p className="font-display text-2xl font-semibold text-ink">{value === null ? "—" : formatNumber(value)}</p>
      </div>
    </div>
  );
}

interface StatsCardsProps {
  total: number | null;
  active: number | null;
}

/**
 * Only counts the backend can answer today. The risk counts ("En alerta",
 * "Riesgo alto") return when the risk engine (F11) exposes them.
 */
export function StatsCards({ total, active }: StatsCardsProps) {
  const iconProps = { size: 20, "aria-hidden": true } as const;
  return (
    <div className="grid grid-cols-2 gap-3">
      <StatCard label="TOTAL ESTUDIANTES" value={total} icon={<Users {...iconProps} />} iconClassName="bg-primary-soft text-muted" />
      <StatCard label="ACTIVOS" value={active} icon={<Check {...iconProps} />} iconClassName="bg-secondary-soft text-secondary" />
    </div>
  );
}
