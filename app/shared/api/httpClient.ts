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
  [/is not ready to register beneficiaries/i, "La institución aún se está preparando para recibir beneficiarios. Intenta de nuevo en unos segundos."],
  [/^Program ".*" does not exist in IES/i, "El programa no pertenece a la institución seleccionada."],
  [/^Program ".*" is inactive/i, "El programa está inactivo."],
  [/^IES ".*" does not exist/i, "La institución no existe."],
  [/^endDate must be after startDate/i, "La fecha de fin debe ser posterior a la fecha de inicio."],
  [/^The dates overlap with the active condonation plan/i, "Las fechas se cruzan con otro plan activo del beneficiario."],
  [/^The activity ".*" needs a description/i, 'La actividad "Otra" necesita una descripción.'],
  [/^A condonation plan cannot change from/i, "El plan ya no está en un estado que permita este paso. Actualiza la página."],
  [/^A condonation plan in \w+ cannot be edited/i, "El plan está bloqueado: solo se corrige en borrador o rechazado."],
  [/^The condonation plan status changed meanwhile/i, "Otra persona cambió el plan mientras tanto. Actualiza la página e intenta de nuevo."],
  [/^Executed activities are recorded only in APPROVED or IN_PROGRESS plans/i, "Solo se registran actividades en planes aprobados o en ejecución. Actualiza la página."],
  [/^Activity ".*" does not belong to condonation plan/i, "La actividad no pertenece a este plan. Actualiza la página."],
  [/^Only the institution operator can correct a rejected plan/i, "Solo el operador de la institución puede corregir un plan rechazado."],
  [/^A rejection requires observations/i, "Para rechazar el plan escribe las observaciones."],
  [/^Catalog activity ".*" does not exist or is inactive/i, "Una de las actividades elegidas ya no está disponible en el catálogo. Elige otra."],
  [/^Beneficiary ".*" does not exist/i, "El estudiante no existe o no está en tu alcance."],
  [/^Condonation plan ".*" does not exist/i, "El plan de condonación no existe o no está en tu alcance."],
];

/** Replaces backend messages that embed ids with Spanish text, and strips any UUID left. */
export function sanitizeApiMessage(message: string): string {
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
