import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { InstitutionStatus } from "../types/institution.types";

export const INSTITUTION_STATUS_BADGES: StatusBadgeMap<InstitutionStatus> = {
  ACTIVE: { label: "Activa", variant: "success" },
  DRAFT: { label: "Borrador", variant: "neutral" },
};
