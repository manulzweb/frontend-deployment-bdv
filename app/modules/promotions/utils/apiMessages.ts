import { ApiError, sanitizeApiMessage } from "~/shared/api/httpClient";

const MESSAGES: Array<[RegExp, string | ((m: RegExpMatchArray) => string)]> = [
  [
    /Academic period "([^"]+)" must be CLOSED for the IES before running promotion/i,
    (m) => `El periodo académico ${m[1]} debe estar cerrado para la institución antes de evaluar o ejecutar promociones.`,
  ],
  [
    /No eligible IES tenant schema found/i,
    "No se encontraron instituciones habilitadas para ejecutar la promoción.",
  ],
  [
    /Cannot adjust classification because promotion has already been executed/i,
    "No puedes ajustar la clasificación porque la promoción ya fue ejecutada para este beneficiario.",
  ],
  [
    /Cannot request an exception because promotion has already been executed/i,
    "No puedes solicitar una excepción porque la promoción ya fue ejecutada.",
  ],
  [
    /Beneficiary is already classified as ELIGIBLE/i,
    "El beneficiario ya está clasificado como Apto y no necesita una excepción.",
  ],
  [
    /An exception request \((\w+)\) already exists/i,
    "Ya existe una solicitud de excepción registrada para este beneficiario en el periodo seleccionado.",
  ],
  [
    /Only PENDING exception requests can be reviewed/i,
    "Solo las excepciones en estado Pendiente pueden aprobarse o rechazarse.",
  ],
  [
    /Rejecting a promotion exception request requires a reason/i,
    "Debes indicar un motivo obligatorio para rechazar la excepción.",
  ],
  [
    /Cannot review this exception because promotion has already been executed/i,
    "No puedes revisar la excepción porque la promoción ya fue ejecutada.",
  ],
  [
    /is classified as REQUIRES_DECISION and needs an explicit individual decision/i,
    "Hay estudiantes clasificados como «Requiere decisión» sin resolución individual. Ajústalos o ejecútalos uno a uno.",
  ],
  [
    /A NOT_ELIGIBLE beneficiary requires an APPROVED exception or manual classification adjustment/i,
    "Un beneficiario No apto requiere una excepción aprobada por Administración o ajuste manual antes de promoverlo.",
  ],
  [
    /has not been evaluated for period "([^"]+)" yet/i,
    (m) => `Aún no existe evaluación de promoción para el periodo ${m[1]}. Ejecuta primero la evaluación del periodo.`,
  ],
  [
    /Target period for next tracking records must differ/i,
    "El periodo destino para abrir fichas nuevas debe ser distinto al periodo evaluado.",
  ],
  [
    /Target period "([^"]+)" must be OPEN/i,
    (m) => `El periodo destino ${m[1]} debe estar Abierto para generar fichas nuevas.`,
  ],
  [
    /Target period "([^"]+)" is closed for IES/i,
    (m) => `El periodo destino ${m[1]} ya cerró el registro de notas para esta institución.`,
  ],
  [
    /Promotion has already been executed for beneficiary/i,
    "La promoción de este beneficiario ya fue ejecutada para el periodo seleccionado.",
  ],
];

export function translatePromotionMessage(message: string): string {
  for (const [pattern, translation] of MESSAGES) {
    const match = message.match(pattern);
    if (match) {
      return typeof translation === "string" ? translation : translation(match);
    }
  }
  return sanitizeApiMessage(message);
}

export function promotionErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error ? error.message : fallback;
  }
  if (error.status === 403) {
    return "Tu rol no tiene permiso para ejecutar esta acción de promoción.";
  }
  if (error.status === 404) {
    return "El registro de promoción o la institución no están disponibles dentro de tu alcance.";
  }
  const raw = (error.details as { message?: unknown } | null)?.message;
  const first = Array.isArray(raw) ? raw[0] : raw;
  const text = typeof first === "string" && first.trim() ? first : error.message;
  return translatePromotionMessage(text) || fallback;
}
