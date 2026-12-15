import { AuthError, baseUrl, fetchAutenticado } from "~/features/auth/auth";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";
const BASE_URL = (import.meta.env.VITE_API_URL || "/api/v1").replace(/\/$/, "");
const AUTH_URL = BASE_URL.replace(/\/api(?:\/v\d+)?$/, "");
let accessToken: string | undefined;
let refreshing: Promise<string | undefined> | undefined;

function refreshSession() {
  refreshing ??= fetch(AUTH_URL + "/auth/refresh", { method: "POST", credentials: "include" })
    .then(async (response) => response.ok ? (await response.json()).token as string : undefined)
    .finally(() => { refreshing = undefined; });
  return refreshing;
}

function isAuthenticatedApi(url: string): boolean {
  try { return url.startsWith(`${baseUrl()}/`); } catch { return false; }
}

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(status: number, message: string, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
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
    const url = `${BASE_URL}${endpoint}`;
    // Requests to the configured API carry the session JWT (BDV-023/021).
    response = isAuthenticatedApi(url) ? await fetchAutenticado(url, config) : await fetch(url, config);
    const requestHeaders = new Headers(config.headers);
    const token = accessToken ?? await refreshSession();
    accessToken = token;
    if (token) requestHeaders.set("Authorization", "Bearer " + token);
    if (!["GET", "HEAD", "OPTIONS"].includes(config.method ?? "GET")) {
      const csrf = await fetch(AUTH_URL + "/api/csrf-token", { credentials: "include" });
      if (!csrf.ok) throw new ApiError(csrf.status, "No se pudo preparar la solicitud.");
      requestHeaders.set("X-CSRF-Token", (await csrf.json()).csrfToken);
    }
    const send = () => fetch(BASE_URL + endpoint, { ...config, headers: requestHeaders });
    response = await send();
    if (response.status === 401 && token) {
      accessToken = accessToken !== token ? accessToken : await refreshSession();
      if (accessToken) {
        requestHeaders.set("Authorization", "Bearer " + accessToken);
        response = await send();
      }
    }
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