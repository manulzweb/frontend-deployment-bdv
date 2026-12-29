import { TRACKING_STATUS_BADGES } from "~/shared/config/trackingStatus";
import { AuthError, apiBaseUrl, fetchAutenticado } from "~/features/auth/auth";

// Una sola sesión: el JWT, su renovación y el CSRF los maneja features/auth/auth.ts.
export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(status: number, message: string, details: unknown = null) {
    super(sanitizeApiMessage(typeof message === "string" ? message : "") || "Ocurrió un error inesperado en el servidor");
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function maskUuids(text: string): string {
  return text.replace(new RegExp(UUID, "gi"), "[identificador]");
}

const KNOWN_MESSAGES: Array<[RegExp, string]> = [
  [/Only the latest published version/i, "Solo se puede crear un borrador a partir de la última versión publicada, si no hay otra posterior."],
  [/is closed for this IES.*grading model/i, "Esta asignación afectaría a un periodo cerrado. Elige un periodo posterior."],
  [/The IES already has a grading model from period/i, "La asignación debe empezar después de la anterior."],
  [/only a PUBLISHED version can be put in force/i, "Solo puedes asignar versiones publicadas."],
  [/Graded records require an explicit/i, "Hay fichas con notas. Cancela esta confirmación, elige conservarlas o solicitar revisión e indica un motivo."],
  [/Duplicate threshold/i, "Hay umbrales duplicados."],
  [/Dimension weights must add up/i, "Las ponderaciones deben sumar 100 %."],
  [/Unknown indicator for this dimension/i, "El indicador no pertenece a la dimensión."],
  [/is not ready to register beneficiaries/i, "La institución aún se está preparando para recibir beneficiarios. Intenta de nuevo en unos segundos."],
  [/^Program ".*" does not exist in IES/i, "El programa no pertenece a la institución seleccionada."],
  [/^Program ".*" is inactive/i, "El programa está inactivo."],
  [/^IES ".*" does not exist/i, "La institución no existe."],
  [/^endDate must be after startDate/i, "La fecha de fin debe ser posterior a la fecha de inicio."],
  [/^The dates overlap with the active condonation plan/i, "Las fechas se cruzan con otro plan activo del beneficiario."],
  [/^The activity ".*" needs a description/i, 'La actividad "Otra" necesita una descripción.'],
  [/^A condonation plan cannot change from/i, "El plan ya no está en un estado que permita este paso. Actualiza la página."],
  [/^The condonation plan is not waiting for a correction/i, "El plan ya no espera tu corrección. Actualiza la página."],
  [/^A condonation plan in \w+ cannot be edited/i, "El plan está bloqueado: solo se corrige en borrador o después de un rechazo."],
  [/^The condonation plan status changed meanwhile/i, "Otra persona cambió el plan mientras tanto. Actualiza la página e intenta de nuevo."],
  [/^Executed activities are recorded only in APPROVED or IN_PROGRESS plans/i, "Solo se registran actividades en planes aprobados o en ejecución. Actualiza la página."],
  [/^Activity ".*" does not belong to condonation plan/i, "La actividad no pertenece a este plan. Actualiza la página."],
  [/^Only the institution operator can correct a rejected plan/i, "Solo el operador de la institución puede corregir un plan rechazado."],
  [/^A rejection requires observations/i, "Para rechazar el plan escribe las observaciones."],
  [/^Catalog activity ".*" does not exist or is inactive/i, "Una de las actividades elegidas ya no está disponible en el catálogo. Elige otra."],
  [/^Beneficiary ".*" does not exist/i, "El estudiante no existe o no está en tu alcance."],
  [/^Condonation plan ".*" does not exist/i, "El plan de condonación no existe o no está en tu alcance."],
  // Evidence files (F10).
  [/^A condonation plan in \w+ does not accept evidences/i, "El plan no admite archivos en su estado actual."],
  [/^The condonation plan does not accept evidences now/i, "El plan no admite archivos en este momento. Actualiza la página."],
  [/^The beneficiary has completed condonation/i, "La condonación ya se completó: no se pueden subir más archivos."],
  [/^The content of the file does not match its extension/i, "El contenido del archivo no corresponde a su extensión."],
  [/^Only these file extensions are allowed/i, "El archivo debe ser PDF, Word o imagen JPG/PNG."],
  [/^A \.\w+ file must be sent as/i, "El tipo del archivo no corresponde a su extensión."],
  [/^The previous evidence already has a newer version/i, "Este archivo ya fue reemplazado. Revisa la versión más reciente."],
  [/^Previous evidence not found/i, "El archivo que quieres reemplazar ya no está disponible."],
  [/^Encrypted (PDF|Office) files/i, "El archivo está protegido con contraseña. Guárdalo sin protección e inténtalo de nuevo."],
  [/files? with active content|cannot be inspected|with (macros|embedded|external|attached)/i, "El archivo tiene contenido que no se admite, como macros, scripts o adjuntos. Guárdalo como PDF simple."],
  // Tracking records (F4, F5) and wellbeing indicators (F7).
  [/^Grades cannot be modified because the academic period is closed/i, "El periodo está cerrado o venció el plazo de notas de esta institución: ya no se pueden modificar."],
  [/^Academic period ".*" is CLOSED and cannot change tracking records/i, "El periodo académico está cerrado: la ficha ya no admite cambios."],
  [/^The tracking record is \w+ and cannot be edited/i, "La ficha no admite cambios en su estado actual. Actualiza la página."],
  [/^Tracking record cannot transition from/i, "La ficha ya no está en un estado que permita este paso. Actualiza la página."],
  [/^Tracking record already exists/i, "El estudiante ya tiene ficha en este periodo. Actualiza la página."],
  [/^Tracking record .*does not exist/i, "La ficha de seguimiento no existe o no está en tu alcance."],
  [/^Beneficiary ".*" is \w+: only ACTIVE beneficiaries can open tracking records/i, "Solo se abren fichas de estudiantes activos."],
  [/^No published grading model is assigned/i, "La institución no tiene un modelo de calificación publicado y asignado para este programa y periodo."],
  [/^A submitted cutoff grade is locked/i, "El corte ya fue enviado: corrígelo indicando el motivo."],
  [/^Only a SUBMITTED cutoff grade requires a correction/i, "Solo se corrige un corte enviado. Actualiza la página."],
  [/^The new correction reason must differ/i, "El motivo de la corrección debe ser distinto del anterior."],
  [/^Grade .* is outside the model scale/i, "La nota está fuera de la escala del modelo."],
  [/^Grade .* exceeds the model precision/i, "La nota tiene más decimales de los que permite el modelo."],
  [/^gradedOn .* must fall within the academic period/i, "La fecha de la nota debe estar dentro del periodo académico."],
  [/^Cutoff ".*" \(position \d+\) must be registered before/i, "Registra primero los cortes anteriores."],
  [/^Required cutoff ".*" \(position \d+\) must be submitted before/i, "Envía primero los cortes obligatorios anteriores."],
  [/^progressPct .* must be strictly/i, "El porcentaje de avance debe aumentar de un corte al siguiente."],
  [/^progressPct is required/i, "Escribe el porcentaje de avance del corte."],
  [/^progressPct must be greater than 0/i, "El avance debe ser mayor que 0 y máximo 100."],
  [/^Projected grade .* exceeds scaleMax/i, "Con ese avance, la nota proyectada supera la escala del modelo."],
  [/^A grade value is required to submit/i, "Escribe la nota para enviar el corte."],
  [/^A cutoff marked as notGraded cannot include a grade/i, "Un corte sin nota no puede llevar nota."],
  [/^notGradedReason is required/i, "Escribe por qué el corte no tiene nota."],
  [/^Observations are mandatory when the academic status/i, "Escribe y guarda las observaciones del periodo: el estado académico es en riesgo o reprobado."],
  [/^Cannot request or approve closure with pending cutoffs/i, "Faltan cortes por enviar para cerrar la ficha."],
  [/^Closure requires both final and normalized grades/i, "La ficha aún no tiene nota final calculada."],
  [/^Cannot request or approve closure without .*extracurricular English/i, "Registra el inglés extracurricular antes de cerrar la ficha."],
  [/^The academic period is closed.*wellbeing indicators cannot change/i, "El periodo está cerrado: los indicadores de bienestar ya no se pueden cambiar."],
  [/^The reporting interval is not active/i, "Hoy está fuera de las fechas del periodo: no se pueden registrar indicadores."],
  [/^The tracking record already has (indicator|this indicator)/i, "Este indicador ya está registrado en la medición actual. Actualiza la página y corrígelo."],
  [/has no scale: it was registered before the scales existed/i, "Este indicador se registró antes de las escalas y no se puede corregir."],
  // Risk engine (F11).
  [/^Assessment not found/i, "El motor aún no ha evaluado al estudiante en este periodo."],
  [/^Risk is not recalculated for this beneficiary status/i, "El riesgo solo se recalcula para estudiantes activos o suspendidos."],
  [/^Institution not found/i, "La institución no existe."],
  [/^The frequency is frozen after the first indicator/i, "La periodicidad ya no se puede cambiar: la ficha tiene mediciones registradas."],
];

/** Replaces backend messages that embed ids with Spanish text, and strips any UUID left. */
export function sanitizeApiMessage(message: string): string {
  const pending = message.match(/^Cannot request or approve closure with pending cutoffs: (.+?)\.?$/i);
  if (pending) return `No se puede cerrar: faltan notas por enviar (${maskUuids(pending[1])}).`;

  const status = message.match(/^Tracking record cannot transition from (\w+) to \w+/i)?.[1];
  if (status && Object.hasOwn(TRACKING_STATUS_BADGES, status)) {
    const { label } = TRACKING_STATUS_BADGES[status as keyof typeof TRACKING_STATUS_BADGES];
    return `La ficha ya está en «${label}» y no permite este paso.`;
  }

  const known = KNOWN_MESSAGES.find(([pattern]) => pattern.test(message));
  if (known) return known[1];
  return message
    .replace(new RegExp(`["']?${UUID}["']?`, "gi"), "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

type MethodOptions = Omit<RequestOptions, "method" | "body">;

async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { body, headers, ...customConfig } = options;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const config: RequestInit = {
    method: options.method || "GET",
    credentials: "include",
    headers: {
      // With FormData the browser sets Content-Type with the multipart boundary.
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    ...customConfig,
  };

  if (body !== undefined) {
    config.body = isFormData ? body : JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetchAutenticado(`${apiBaseUrl()}${endpoint}`, config);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // An explicit cancellation (AbortController) is not a network failure.
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    if (error instanceof AuthError) {
      throw new ApiError(error.status, error.message, { code: error.code });
    }
    // fetch throws TypeError ("Failed to fetch") when there is no connection,
    // the server is unreachable or CORS blocks the request.
    throw new ApiError(
      0,
      "No se pudo conectar con el servidor. Verifica tu conexión e intenta nuevamente.",
      error,
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const rawMessage =
      data?.message || "Ocurrió un error inesperado en el servidor";
    const message = Array.isArray(rawMessage) ? rawMessage[0] : rawMessage;
    throw new ApiError(response.status, message, data);
  }

  return data as T;
}

export const httpClient = Object.assign(request, {
  get: <T>(endpoint: string, options?: MethodOptions) =>
    request<T>(endpoint, { ...options, method: "GET" }),

  post: <T>(endpoint: string, body?: unknown, options?: MethodOptions) =>
    request<T>(endpoint, { ...options, method: "POST", body }),

  put: <T>(endpoint: string, body?: unknown, options?: MethodOptions) =>
    request<T>(endpoint, { ...options, method: "PUT", body }),

  patch: <T>(endpoint: string, body?: unknown, options?: MethodOptions) =>
    request<T>(endpoint, { ...options, method: "PATCH", body }),

  delete: <T>(endpoint: string, options?: Omit<RequestOptions, "method">) =>
    request<T>(endpoint, { ...options, method: "DELETE" }),
});
