import { ApiError, sanitizeApiMessage } from "~/shared/api/httpClient";

/**
 * Spanish text for the messages of bdv-backend src/modules/grading-models
 * (rules/version-content.rules.ts and the services). Unknown messages pass through.
 */
const MESSAGES: Array<[RegExp, string | ((match: RegExpMatchArray) => string)]> = [
  [/^scaleMin must be lower than scaleMax/i, "La escala mínima debe ser menor que la máxima."],
  [/^passingGrade must be within the scale/i, "La nota aprobatoria debe estar dentro de la escala."],
  [/^riskThreshold must be within the scale/i, "El umbral de riesgo debe estar dentro de la escala."],
  [/^englishPassingGrade must be within the scale/i, "La nota aprobatoria de inglés debe estar dentro de la escala."],
  [/^minAttendancePct is required/i, "Indica la asistencia mínima solo si se controla la asistencia."],
  [/^englishPassingGrade is required/i, "Indica la nota de inglés solo si el inglés aplica."],
  [/^maxFailedSubjects is required/i, "Indica el máximo de materias perdidas solo si se controla."],
  [/^projectProgress is required/i, "La proyección del avance solo aplica al modo % de avance."],
  [/^The DIRECT mode has exactly one grade/i, "La nota directa tiene exactamente una nota."],
  [/^The AVERAGE mode needs averageType/i, "Elige si el promedio es simple o ponderado."],
  [/^The AVERAGE mode needs (\d+) to (\d+) grades/i, (m) => `El promedio necesita de ${m[1]} a ${m[2]} notas.`],
  [/^A CUTOFFS version has 1 to (\d+) cutoffs/i, (m) => `Un modelo por cortes tiene de 1 a ${m[1]} cortes.`],
  [/^A version needs at least one component/i, "Agrega al menos un corte o una nota."],
  [/^Component names must be unique/i, "Los nombres de los cortes o notas no se pueden repetir."],
  [/^Only weighted cutoffs or a weighted average take weightPct/i, "Solo los cortes ponderados o el promedio ponderado llevan peso."],
  [/^Every weighted component needs a weightPct/i, "Cada corte o nota ponderada necesita su peso."],
  [/^The weights must add up to 100 \(they add up to ([\d.]+)\)/i, (m) => `Los pesos deben sumar 100 % (suman ${m[1]} %).`],
  [/^A grading model with code "(.+)" already exists/i, (m) => `Ya existe un modelo con el código ${m[1]}.`],
  [/only a DRAFT can change/i, "Esta versión ya no es un borrador y no se puede modificar."],
  [/only a PUBLISHED version can be put in force/i, "Solo una versión publicada se puede asignar a la IES."],
  [/^Period "(.+)" is closed for this IES/i, (m) => `El periodo ${m[1]} está cerrado para esta IES: reábrelo antes de cambiar su modelo.`],
  [/^The IES already has a grading model from period "(.+)"/i, (m) => `La IES ya tiene un modelo desde el periodo ${m[1]}: el nuevo debe empezar en un periodo posterior.`],
  [/^Only an administrator can edit the grading model catalog/i, "Solo un administrador puede crear o editar modelos de calificación."],
];

export function translateGradingMessage(message: string): string {
  for (const [pattern, text] of MESSAGES) {
    const match = message.match(pattern);
    if (match) return typeof text === "string" ? text : text(match);
  }
  // Unknown messages keep their text, without the ids they may embed.
  return sanitizeApiMessage(message);
}

/** Every message of an API error (a 400 may carry several), in Spanish. */
export function gradingErrorMessages(error: unknown, fallback: string): string[] {
  if (!(error instanceof ApiError)) return [error instanceof Error ? error.message : fallback];
  if (error.status === 403) return ["Tu rol no tiene permiso para configurar modelos de calificación."];
  const raw = (error.details as { message?: unknown } | null)?.message;
  const list = Array.isArray(raw) ? raw.map(String) : [typeof raw === "string" ? raw : error.message];
  return list.filter(Boolean).map(translateGradingMessage);
}
