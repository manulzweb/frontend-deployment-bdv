import type { ReactNode } from "react";
import { BookOpen, CircleCheck, CirclePause, Users } from "lucide-react";
import type { ProgramStats } from "../types/program.types";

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
        <p className="font-display text-2xl font-semibold text-ink tabular-nums">
          {value === null ? "—" : value.toLocaleString("es-CO")}
        </p>
      </div>
    </div>
  );
}

/** Summary cards of `GET /program-stats` for one IES; "—" while loading or on error. */
export function ProgramStatsCards({ stats }: { stats: ProgramStats | null }) {
  const iconProps = { size: 20, "aria-hidden": true } as const;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        label="TOTAL PROGRAMAS"
        value={stats?.total ?? null}
        icon={<BookOpen {...iconProps} />}
        iconClassName="bg-primary-soft text-ink"
      />
      <StatCard
        label="ACTIVOS"
        value={stats?.active ?? null}
        icon={<CircleCheck {...iconProps} />}
        iconClassName="bg-secondary-soft text-secondary"
      />
      <StatCard
        label="INACTIVOS"
        value={stats?.inactive ?? null}
        icon={<CirclePause {...iconProps} />}
        iconClassName="bg-risk-mod/15 text-[#8a6500]"
      />
      <StatCard
        label="BENEFICIARIOS VINCULADOS"
        value={stats?.linkedBeneficiaries ?? null}
        icon={<Users {...iconProps} />}
        iconClassName="bg-risk-low/10 text-risk-low"
      />
    </div>
  );
}
