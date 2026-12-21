import { apiUrlConfigurada } from "~/shared/config/env";
import { CODIGOS_ERROR, errorApiSchema, passwordSchema, tokenSchema, usuarioSchema, type Usuario } from "./schemas";

export type { Alcance, Permiso, Rol, Usuario } from "./schemas";

export const passwordChecks = {
  length: (value: string) => value.length >= 8,
  upper: (value: string) => /[A-Z]/.test(value),
  lower: (value: string) => /[a-z]/.test(value),
  number: (value: string) => /\d/.test(value),
  symbol: (value: string) => /[^A-Za-z0-9\s]/.test(value),
};
export function passwordScore(value: string) { return Object.values(passwordChecks).filter((check) => check(value)).length; }
export function validPassword(value: string) { return passwordSchema.safeParse(value).success; }

// El JWT y el usuario viven solo en memoria; la sesión persiste en la cookie httpOnly.
let jwt: string | null = null;
let usuario: Usuario | null = null;
let renewal: Promise<boolean> | null = null;
let csrfToken: string | null = null;
let csrfPending: Promise<string | null> | null = null;
let restoring: Promise<Usuario | null> | null = null;

// ── Rate limiting (HTTP 429, NestJS Throttler) ──────────────────────────────
// After a 429 every request waits out the pause instead of extending the block with a new burst.
let pausaHasta = 0;
function esperar(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const cancel = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

/** Retry-After in seconds or as an HTTP date; otherwise exponential backoff with jitter (1 s, 2 s, 4 s). */
function demoraTrasLimite(response: Response, intento: number): number {
  const cabecera = response.headers.get("Retry-After");
  const segundos = cabecera === null ? NaN : Number(cabecera);
  if (Number.isFinite(segundos)) return Math.min(segundos * 1000, 60_000);
  const fecha = cabecera ? Date.parse(cabecera) - Date.now() : NaN;
  if (Number.isFinite(fecha) && fecha > 0) return Math.min(fecha, 60_000);
  return 1000 * 2 ** intento + Math.random() * 300;
}

/**
 * fetch that respects the shared pause and, for idempotent calls, retries a 429 up to twice.
 * Writes and logins are never retried automatically.
 */
async function fetchConLimite(url: string, init: RequestInit, reintentable: boolean): Promise<Response> {
  for (let intento = 0; ; intento++) {
    init.signal?.throwIfAborted();
    const espera = pausaHasta - Date.now();
    if (espera > 0) await esperar(espera, init.signal);
    const response = await fetch(url, init);
    if (response.status !== 429) return response;
    pausaHasta = Math.max(pausaHasta, Date.now() + demoraTrasLimite(response, intento));
    if (!reintentable || intento >= 2) return response;
  }
}
const oyentes = new Set<(usuario: Usuario | null) => void>();

export class AuthError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); this.name = "AuthError"; }
}

/**
 * Base de la API (`…/api/v1`): ahí viven /auth/*, /csrf-token y los módulos de negocio.
 * VITE_API_URL puede ser la raíz del backend (http://localhost:3000) o la base (…/api/v1);
 * sin valor se usa el mismo origen, que en desarrollo el proxy de Vite reenvía al backend.
 */
export function apiBaseUrl(): string {
  const raiz = apiUrlConfigurada().trim().replace(/\/+$/, "").replace(/\/api(?:\/v\d+)?$/, "");
  return `${raiz}/api/v1`;
}

/** Solo se adjunta el JWT a la API configurada, nunca a otro origen. */
function esUrlDeLaApi(url: string): boolean {
  return url.startsWith(`${apiBaseUrl()}/`);
}

function setUsuario(valor: Usuario | null) {
  usuario = valor;
  for (const oyente of oyentes) oyente(valor);
}

function limpiarSesion() { jwt = null; csrfToken = null; setUsuario(null); }

/** Suscribe a cambios de la sesión (login, logout, vencimiento). */
export function onSesionCambia(oyente: (usuario: Usuario | null) => void): () => void {
  oyentes.add(oyente);
  return () => { oyentes.delete(oyente); };
}

export async function errorFrom(response: Response): Promise<AuthError> {
  const parsed = errorApiSchema.safeParse(await response.clone().json().catch(() => null));
  const body = parsed.success ? parsed.data : { code: undefined, message: undefined };
  if (body.code === CODIGOS_ERROR.cuentaMalConfigurada) return new AuthError("Tu cuenta no está configurada correctamente. Contacta al administrador.", response.status, body.code);
  if (body.code === CODIGOS_ERROR.cuentaInactiva) return new AuthError("Tu cuenta está inactiva. Contacta al administrador.", response.status, body.code);
  if (response.status === 401) return new AuthError("Correo o contraseña incorrectos, o sesión vencida.", 401, body.code);
  if (response.status === 403) return new AuthError("No tiene permiso para realizar esta acción.", 403, body.code);
  if (response.status === 404) return new AuthError("No encontrado.", 404, body.code);
  if (response.status === 429) return new AuthError("Demasiados intentos. Espere e inténtelo de nuevo.", 429, body.code);
  return new AuthError(body.message ?? "No se pudo completar la solicitud.", response.status, body.code);
}

export async function renovarToken(): Promise<boolean> {
  if (renewal) return renewal;
  renewal = (async () => {
    const response = await fetchConLimite(`${apiBaseUrl()}/auth/refresh`, { method: "POST", credentials: "include" }, true);
    // A rate-limited refresh keeps the session: the cookie is still valid, only the server asked to wait.
    if (response.status === 429) throw await errorFrom(response);
    const parsed = response.ok ? tokenSchema.safeParse(await response.json().catch(() => null)) : null;
    if (!parsed?.success) { limpiarSesion(); return false; }
    jwt = parsed.data.token;
    return true;
  })().finally(() => { renewal = null; });
  return renewal;
}

const METODOS_SEGUROS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Token CSRF de doble envío que el backend exige en las escrituras fuera de /auth. */
async function obtenerCsrf(forzar = false): Promise<string | null> {
  if (csrfToken && !forzar) return csrfToken;
  // Concurrent writes share one /csrf-token request.
  if (csrfPending) return csrfPending;
  csrfPending = (async () => {
    const response = await fetchConLimite(`${apiBaseUrl()}/csrf-token`, { credentials: "include" }, true);
    if (!response.ok) throw await errorFrom(response);
    const body = await response.json().catch(() => null) as { csrfToken?: unknown } | null;
    csrfToken = typeof body?.csrfToken === "string" ? body.csrfToken : null;
    return csrfToken;
  })().finally(() => { csrfPending = null; });
  return csrfPending;
}

/**
 * Ejecuta una llamada autenticada a la API (Bearer JWT, renovación ante 401 y
 * CSRF en escrituras) y devuelve la respuesta sin lanzar por estado HTTP.
 * Solo acepta URLs del backend configurado, para no filtrar el JWT a otro origen.
 */
export async function fetchAutenticado(url: string, init: RequestInit = {}): Promise<Response> {
  if (!esUrlDeLaApi(url)) throw new Error("La URL no pertenece a la API configurada.");
  init.signal?.throwIfAborted();
  if (!jwt && !(await renovarToken())) throw new AuthError("Inicie sesión para continuar.", 401);
  const metodo = (init.method ?? "GET").toUpperCase();
  const escritura = !METODOS_SEGUROS.has(metodo);
  let csrf = escritura ? await obtenerCsrf() : null;
  const call = () => fetchConLimite(url, {
    ...init,
    credentials: "include",
    headers: {
      ...Object.fromEntries(new Headers(init.headers)),
      Authorization: `Bearer ${jwt}`,
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
  }, !escritura);
  const tokenUsado = jwt;
  let response = await call();
  if (response.status === 401) {
    const error = await errorFrom(response);
    if (error.code === CODIGOS_ERROR.cuentaMalConfigurada || error.code === CODIGOS_ERROR.cuentaInactiva) throw error;
    // Another request may already have renewed the token: reuse it instead of refreshing again.
    if (jwt === tokenUsado && !(await renovarToken())) throw new AuthError("La sesión venció. Inicie sesión de nuevo.", 401);
    response = await call();
  } else if (response.status === 403 && escritura && (await errorFrom(response)).code === CODIGOS_ERROR.csrfInvalido) {
    csrf = await obtenerCsrf(true);
    response = await call();
  }
  return response;
}

/** Igual que `fetchAutenticado`, con ruta relativa a `/api/v1` y error tipado si la respuesta no es 2xx. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("La ruta de API debe ser relativa.");
  const response = await fetchAutenticado(`${apiBaseUrl()}${path}`, init);
  if (!response.ok) throw await errorFrom(response);
  return response;
}

export async function obtenerUsuario(): Promise<Usuario> {
  const response = await apiFetch("/auth/me");
  const parsed = usuarioSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new AuthError("Respuesta de usuario inválida.", 0, "usuario_invalido");
  setUsuario(parsed.data);
  return parsed.data;
}

export async function login(email: string, password: string, rememberMe: boolean): Promise<Usuario> {
  const response = await fetch(`${apiBaseUrl()}/auth/login`, {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password, rememberMe }),
  });
  if (!response.ok) throw await errorFrom(response);
  if (!(await renovarToken())) throw new AuthError("No se pudo obtener la sesión.", 401);
  return obtenerUsuario();
}

export async function requestPasswordReset(email: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl()}/auth/forgot-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  if (!response.ok) throw await errorFrom(response);
}

export const ENLACE_INVALIDO = "El enlace de recuperación no es válido, ya se usó o venció. Solicita uno nuevo.";

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  if (!validPassword(newPassword)) throw new AuthError("La contraseña no cumple la política de seguridad.", 400);
  const response = await fetch(`${apiBaseUrl()}/auth/reset-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });
  // La política ya se validó aquí: un 400 del backend significa enlace inválido, usado o vencido.
  if (response.status === 400) throw new AuthError(ENLACE_INVALIDO, 400, "enlace_invalido");
  if (!response.ok) throw await errorFrom(response);
}

export async function restaurarSesion(): Promise<Usuario | null> {
  // StrictMode and parallel guards share one restoration (one refresh, one /auth/me).
  if (restoring) return restoring;
  restoring = (async () => {
    try {
      if (!(await renovarToken())) return null;
      return await obtenerUsuario();
    } catch (error) {
      if (error instanceof AuthError && (error.code === CODIGOS_ERROR.cuentaMalConfigurada || error.code === CODIGOS_ERROR.cuentaInactiva)) throw error;
      // A 429 is not an expired session: keep the cookie and let the next attempt restore it.
      if (error instanceof AuthError && error.status === 429) return null;
      limpiarSesion(); return null;
    }
  })().finally(() => { restoring = null; });
  return restoring;
}

export async function logout(): Promise<void> {
  try { await fetch(`${apiBaseUrl()}/auth/logout`, { method: "POST", credentials: "include" }); }
  finally { limpiarSesion(); }
}

export function usuarioActual(): Usuario | null { return usuario; }
