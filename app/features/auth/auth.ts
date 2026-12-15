import { errorApiSchema, passwordSchema, tokenSchema, usuarioSchema, type Usuario } from "./schemas";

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
let csrfDisponible = true;
const oyentes = new Set<(usuario: Usuario | null) => void>();

export class AuthError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); this.name = "AuthError"; }
}

/**
 * Raíz del backend (donde viven /auth/* y /api/csrf-token). VITE_API_URL puede ser la raíz
 * (http://localhost:3002) o la base de la API (…/api/v1); sin valor se usa el mismo origen,
 * que en desarrollo el proxy de Vite reenvía al backend.
 */
export function baseUrl(): string {
  const configurada = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
  return configurada.trim().replace(/\/+$/, "").replace(/\/api(?:\/v\d+)?$/, "");
}

/** Base de los módulos de negocio (/ies, /periods, /beneficiaries, /users…). */
export function apiBaseUrl(): string {
  return `${baseUrl()}/api/v1`;
}

function esUrlDelBackend(url: string): boolean {
  const raiz = baseUrl();
  return raiz ? url.startsWith(`${raiz}/`) : url.startsWith("/") && !url.startsWith("//");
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
  if (body.code === "cuenta_mal_configurada") return new AuthError("Contacte al administrador.", 401, body.code);
  if (response.status === 401) return new AuthError("Correo o contraseña incorrectos, o sesión vencida.", 401, body.code);
  if (response.status === 403) return new AuthError("No tiene permiso para realizar esta acción.", 403, body.code);
  if (response.status === 404) return new AuthError("No encontrado.", 404, body.code);
  if (response.status === 429) return new AuthError("Demasiados intentos. Espere e inténtelo de nuevo.", 429, body.code);
  return new AuthError(body.message ?? "No se pudo completar la solicitud.", response.status, body.code);
}

async function pedirToken(): Promise<Response> {
  // Contrato HU-24: GET /auth/token. La rama HU-21 usa POST /auth/refresh.
  const response = await fetch(`${baseUrl()}/auth/token`, { credentials: "include" });
  if (response.status !== 404) return response;
  return fetch(`${baseUrl()}/auth/refresh`, { method: "POST", credentials: "include" });
}

export async function renovarToken(): Promise<boolean> {
  if (renewal) return renewal;
  renewal = (async () => {
    const response = await pedirToken();
    const parsed = response.ok ? tokenSchema.safeParse(await response.json().catch(() => null)) : null;
    if (!parsed?.success) { limpiarSesion(); return false; }
    jwt = parsed.data.token;
    return true;
  })().finally(() => { renewal = null; });
  return renewal;
}

const METODOS_SEGUROS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Token CSRF de doble envío (solo existe en la rama HU-21; si no hay endpoint se omite). */
async function obtenerCsrf(forzar = false): Promise<string | null> {
  if (!csrfDisponible) return null;
  if (csrfToken && !forzar) return csrfToken;
  const response = await fetch(`${baseUrl()}/api/csrf-token`, { credentials: "include" });
  if (response.status === 404) { csrfDisponible = false; return null; }
  const body = await response.json().catch(() => null) as { csrfToken?: unknown } | null;
  csrfToken = typeof body?.csrfToken === "string" ? body.csrfToken : null;
  return csrfToken;
}

/**
 * Ejecuta una llamada autenticada a la API (Bearer JWT, renovación ante 401 y
 * CSRF en escrituras) y devuelve la respuesta sin lanzar por estado HTTP.
 * Solo acepta URLs del backend configurado, para no filtrar el JWT a otro origen.
 */
export async function fetchAutenticado(url: string, init: RequestInit = {}): Promise<Response> {
  if (!esUrlDelBackend(url)) throw new Error("La URL no pertenece a la API configurada.");
  if (!jwt && !(await renovarToken())) throw new AuthError("Inicie sesión para continuar.", 401);
  const metodo = (init.method ?? "GET").toUpperCase();
  const escritura = !METODOS_SEGUROS.has(metodo);
  let csrf = escritura ? await obtenerCsrf() : null;
  const call = () => fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      ...Object.fromEntries(new Headers(init.headers)),
      Authorization: `Bearer ${jwt}`,
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
  });
  let response = await call();
  if (response.status === 401) {
    const error = await errorFrom(response);
    if (error.code === "cuenta_mal_configurada") throw error;
    if (!(await renovarToken())) throw new AuthError("La sesión venció. Inicie sesión de nuevo.", 401);
    response = await call();
  } else if (response.status === 403 && escritura && (await errorFrom(response)).code === "INVALID_CSRF_TOKEN") {
    csrf = await obtenerCsrf(true);
    response = await call();
  }
  return response;
}

/** Igual que `fetchAutenticado`, con ruta relativa y error tipado si la respuesta no es 2xx. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("La ruta de API debe ser relativa.");
  const response = await fetchAutenticado(`${baseUrl()}${path}`, init);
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
  const response = await fetch(`${baseUrl()}/auth/login`, {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password, rememberMe }),
  });
  if (!response.ok) throw await errorFrom(response);
  if (!(await renovarToken())) throw new AuthError("No se pudo obtener la sesión.", 401);
  return obtenerUsuario();
}

export async function requestPasswordReset(email: string): Promise<void> {
  const response = await fetch(`${baseUrl()}/auth/forgot-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  if (!response.ok) throw await errorFrom(response);
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  if (!validPassword(newPassword)) throw new AuthError("La contraseña no cumple la política de seguridad.", 400);
  const response = await fetch(`${baseUrl()}/auth/reset-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });
  if (!response.ok) throw await errorFrom(response);
}

export async function restaurarSesion(): Promise<Usuario | null> {
  try {
    if (!(await renovarToken())) return null;
    return await obtenerUsuario();
  } catch (error) {
    if (error instanceof AuthError && error.code === "cuenta_mal_configurada") throw error;
    limpiarSesion(); return null;
  }
}

export async function logout(): Promise<void> {
  try { await fetch(`${baseUrl()}/auth/logout`, { method: "POST", credentials: "include" }); }
  finally { limpiarSesion(); }
}

export function usuarioActual(): Usuario | null { return usuario; }
