import { displayWindowName } from "~/modules/periods/utils/date";

const LEVELS: Record<string, string> = { MINIMAL: "mínimo", LOW: "bajo", MODERATE: "moderado", HIGH: "alto", NO_DATA: "sin información" };

/** Sentences the backend writes by itself in English. */
const SENTENCES: Array<[RegExp, (...groups: string[]) => string]> = [
  [/Overall risk is (MINIMAL|LOW|MODERATE|HIGH|NO_DATA)\./g, (level) => `El riesgo general es ${LEVELS[level]}.`],
  [/Self-report is ON_ALERT\./g, () => "El autorreporte está en alerta."],
  [/Beneficiary was not promoted\./g, () => "El estudiante no fue promovido."],
  [/Semester progression requirements were not met\./g, () => "No se cumplieron los requisitos para pasar de semestre."],
  [/Cutoff grades were not submitted before the deadline\./g, () => "Las notas del corte no se enviaron antes de la fecha límite."],
  [/^Self-report not submitted: (.+)\.$/g, (windows) => `Autorreporte sin enviar: ${windows.split(", ").map(displayWindowName).join(", ")}.`],
  [/^Resolved by the student record\.$/g, () => "Se resolvió con la información registrada del estudiante."],
  [/^Overall risk decreased\.$/g, () => "El riesgo general bajó."],
  [/^Superseded by a later period\.$/g, () => "La reemplazó una alerta de un periodo posterior."],
  [
    /^Review the unmet requirements for semester (\d+), agree on corrective actions with the student and reassess progress before the next promotion\.$/g,
    (semester) => `Revisar los requisitos que faltaron en el semestre ${semester}, acordar acciones de mejora con el estudiante y evaluar el avance antes de la próxima promoción.`,
  ],
];

/** Automatic alert texts in Spanish; whatever a person wrote is shown as saved. */
export function alertText(text: string): string {
  return SENTENCES.reduce(
    (current, [pattern, translate]) => current.replace(pattern, (_match, ...groups: string[]) => translate(...groups)),
    text,
  );
}
