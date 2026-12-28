import { ArrowDown, ArrowLeftRight, ArrowUp, type LucideIcon } from "lucide-react";
import type { StudentRisk } from "~/modules/risk/services/riskService";
import { TREND_LABELS, toRiskLevel } from "~/modules/risk/utils/risk";
import { Skeleton } from "~/shared/ui/primitives";
import type { OverviewSource } from "../hooks/useFollowUpOverview";
import type { RiskLevel } from "../types/student.types";
import { RiskBadge } from "./RiskBadge";

/** The arrow shows the level, not the trend: up for high risk, down for low. */
const LEVEL_ARROWS: Record<RiskLevel, { Icon: LucideIcon; color: string }> = {
  high: { Icon: ArrowUp, color: "text-danger" },
  moderate: { Icon: ArrowLeftRight, color: "text-warning" },
  low: { Icon: ArrowDown, color: "text-secondary" },
  minimal: { Icon: ArrowDown, color: "text-secondary" },
  none: { Icon: ArrowLeftRight, color: "text-muted" },
};

/** Risk level of a beneficiary in the current period; the trend is the tooltip of the arrow. */
export function StudentRiskCell({ source, studentId }: { source: OverviewSource<StudentRisk>; studentId: string }) {
  if (source.status === "loading") return <Skeleton className="h-5 w-24" />;
  if (source.status === "error") return <span className="text-[13px] text-muted">No disponible</span>;
  const row = source.rows.get(studentId);
  const level = row ? toRiskLevel(row.level) : "none";
  const { Icon, color } = LEVEL_ARROWS[level];
  const trend = row?.trend ? `Tendencia: ${TREND_LABELS[row.trend].toLowerCase()}` : "Sin tendencia registrada";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-flex shrink-0 ${color}`} title={trend}>
        <Icon size={18} strokeWidth={2.5} aria-hidden />
        <span className="sr-only">{trend}</span>
      </span>
      <RiskBadge level={level} />
    </span>
  );
}
