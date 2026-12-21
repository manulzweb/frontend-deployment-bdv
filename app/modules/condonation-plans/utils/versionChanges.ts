import { durationLabel, planDate } from "../constants/status";
import type { PlanVersionContent } from "../services/planService";

/** Names the content only has ids for. */
export interface VersionNames {
  activityName: (catalogItemId: string) => string;
  periodCode: (periodId: string) => string;
}

export interface VersionField { label: string; value: string }
export interface VersionChange { label: string; before: string; after: string }

const hours = (value: number) => `${value.toLocaleString("es-CO")} h`;

/** "Jornadas de apoyo · 20 h", one line per activity. */
function activitiesText(content: PlanVersionContent, names: VersionNames): string {
  if (content.activities.length === 0) return "Sin actividades";
  return content.activities
    .map((activity) => [names.activityName(activity.catalogItemId), activity.description, hours(activity.committedHours)].filter(Boolean).join(" · "))
    .join("\n");
}

/** The content of a version as the plan panel names its fields, in the panel order. */
export function versionFields(content: PlanVersionContent, names: VersionNames): VersionField[] {
  return [
    { label: "Modalidad", value: content.modality },
    { label: "Año", value: String(content.year) },
    { label: "Periodo", value: names.periodCode(content.periodId) },
    { label: "Duración", value: durationLabel(content.durationValue, content.durationUnit) },
    { label: "Horas comprometidas", value: hours(content.intensityHours) },
    { label: "Fecha de inicio", value: planDate(content.startDate) },
    { label: "Fecha de fin", value: planDate(content.endDate) },
    { label: "Actividades", value: activitiesText(content, names) },
    { label: "Observaciones", value: content.objectives.trim() || "Sin observaciones." },
    ...(content.description?.trim() ? [{ label: "Descripción", value: content.description.trim() }] : []),
  ];
}

/** Fields that differ from the previous version, as the panel shows them. */
export function versionChanges(previous: PlanVersionContent, current: PlanVersionContent, names: VersionNames): VersionChange[] {
  const before = new Map(versionFields(previous, names).map(({ label, value }) => [label, value]));
  const after = versionFields(current, names);
  const labels = new Set([...before.keys(), ...after.map(({ label }) => label)]);
  const afterOf = new Map(after.map(({ label, value }) => [label, value]));
  return [...labels].flatMap((label) => {
    const [old, value] = [before.get(label) ?? "Sin valor", afterOf.get(label) ?? "Sin valor"];
    return old === value ? [] : [{ label, before: old, after: value }];
  });
}
