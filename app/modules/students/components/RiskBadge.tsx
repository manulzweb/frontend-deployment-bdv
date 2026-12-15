import { RISK_DOT_CLASSES, RISK_LABELS } from "../constants/risk";
import type { RiskLevel } from "../types/student.types";

export function RiskBadge({ level = "none" }: { level?: RiskLevel }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2.5 py-[3px] text-xs font-bold text-ink">
      <span className={`size-2 rounded-full ${RISK_DOT_CLASSES[level]}`} />
      {RISK_LABELS[level]}
    </span>
  );
}
