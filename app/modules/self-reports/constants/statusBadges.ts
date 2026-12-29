import type { StatusBadgeMap } from "~/shared/components/StatusBadge";

/** Whether the student submitted the self-report. */
export type SubmissionStatus = "SUBMITTED" | "MISSING";
export const STATUS_BADGES: StatusBadgeMap<SubmissionStatus> = {
  SUBMITTED: { label: "Enviado", variant: "success" },
  MISSING: { label: "Sin enviar", variant: "warning" },
};
