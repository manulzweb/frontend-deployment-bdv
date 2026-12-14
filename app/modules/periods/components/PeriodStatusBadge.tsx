import {
  StatusBadge,
  type StatusBadgeMap,
} from "~/shared/components/StatusBadge";
import type { PeriodStatus } from "../types/period.types";

const PERIOD_STATUS_BADGES: StatusBadgeMap<PeriodStatus> = {
  SCHEDULED: { label: "Programado", variant: "warning" },
  OPEN: { label: "Abierto", variant: "success" },
  CLOSED: { label: "Cerrado", variant: "neutral" },
};

interface PeriodStatusBadgeProps {
  status: PeriodStatus;
}

export function PeriodStatusBadge({ status }: PeriodStatusBadgeProps) {
  return <StatusBadge status={status} options={PERIOD_STATUS_BADGES} />;
}
