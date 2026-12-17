import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { ProgramSchedule } from "../types/program.types";

export const PROGRAM_SCHEDULE_LABELS: Record<ProgramSchedule, string> = {
  DAY: "Diurno",
  NIGHT: "Nocturno",
  MIXED: "Mixto",
  VIRTUAL: "Virtual",
};

export const PROGRAM_SCHEDULES = Object.keys(
  PROGRAM_SCHEDULE_LABELS,
) as ProgramSchedule[];

export type ProgramStatusKey = "ACTIVE" | "INACTIVE";

export const PROGRAM_STATUS_BADGES: StatusBadgeMap<ProgramStatusKey> = {
  ACTIVE: { label: "Activo", variant: "success" },
  INACTIVE: { label: "Inactivo", variant: "neutral" },
};
