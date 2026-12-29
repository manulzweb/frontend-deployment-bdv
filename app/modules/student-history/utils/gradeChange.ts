import { formatCalendarDate } from "~/modules/students/utils/format";
import type { GradeEntry, GradeSnapshot } from "../services/historyService";

const number = (value: number) => value.toLocaleString("es-CO", { maximumFractionDigits: 2 });

/** What kind of change an entry is. Only the correction of a submitted cutoff has a reason. */
export function changeLabel({ reason, previousValue, newValue }: GradeEntry): string {
  if (reason) return "Corrección";
  if (newValue?.status === "SUBMITTED" && previousValue?.status !== "SUBMITTED") return "Envío";
  return previousValue ? "Cambio del borrador" : "Registro";
}

export function gradeText(snapshot: GradeSnapshot | null): string {
  if (!snapshot) return "Sin registro";
  if (snapshot.notGraded) return "Sin nota";
  const value = snapshot.grade ?? snapshot.cumulativeGrade;
  return value === null ? "—" : number(value);
}

export interface FieldChange { label: string; before: string | null; after: string }

/** The fields that differ between both snapshots; `before` is null when there was no earlier value. */
export function fieldChanges({ previousValue, newValue }: GradeEntry): FieldChange[] {
  if (!newValue) return [];
  const fields: Array<[string, (snapshot: GradeSnapshot) => string]> = [
    ["Nota", gradeText],
    ["Avance", (snapshot) => (snapshot.progressPct === null ? "—" : `${number(snapshot.progressPct)} %`)],
    ["Fecha de la nota", (snapshot) => (snapshot.gradedOn ? formatCalendarDate(snapshot.gradedOn) : "—")],
    ["Motivo sin nota", (snapshot) => snapshot.notGradedReason ?? "—"],
    ["Observación", (snapshot) => snapshot.notes ?? "—"],
  ];
  return fields.flatMap(([label, read]): FieldChange[] => {
    const after = read(newValue);
    if (!previousValue) return after === "—" ? [] : [{ label, before: null, after }];
    const before = read(previousValue);
    return before === after ? [] : [{ label, before, after }];
  });
}
