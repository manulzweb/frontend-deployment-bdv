import type { RiskLevel } from "../types/student.types";

/** Levels of section 8.2 of the functional design. */
export const RISK_LABELS: Record<RiskLevel, string> = {
  minimal: "Mínimo",
  low: "Bajo",
  moderate: "Moderado",
  high: "Alto",
  none: "Sin información",
};

/** Dot color of each level, from the `risk-*` tokens of app.css. */
export const RISK_DOT_CLASSES: Record<RiskLevel, string> = {
  minimal: "bg-risk-min",
  low: "bg-risk-low",
  moderate: "bg-risk-mod",
  high: "bg-risk-high",
  none: "bg-risk-na",
};
