import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { InstitutionStatus } from "../types/institution.types";

export const INSTITUTION_STATUS_BADGES: StatusBadgeMap<InstitutionStatus> = {
  ACTIVE: { label: "Activa", variant: "success" },
  DRAFT: { label: "Borrador", variant: "neutral" },
  INACTIVE: { label: "Inactiva", variant: "danger" },
};

export const INSTITUTION_STATUSES = Object.keys(INSTITUTION_STATUS_BADGES) as InstitutionStatus[];
