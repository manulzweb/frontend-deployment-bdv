export type Rol = "ADMIN" | "OPERADOR" | "ESTUDIANTE";
export type Permiso =
  | "ies:configurar" | "modelo:configurar" | "estudiantes:gestionar"
  | "ficha:registrar" | "ficha:revisar" | "periodo:cierre:solicitar"
  | "periodo:cierre:aprobar" | "periodo:reabrir" | "promocion:ejecutar"
  | "promocion:aprobar-excepcion" | "autorreporte:diligenciar"
  | "plan:editar" | "plan:actividades:registrar" | "plan:aprobar"
  | "evidencia:cargar" | "reportes:ver" | "exportar" | "bitacora:ver";
export type Alcance =
  | { tipo: "GLOBAL" }
  | { tipo: "IES"; iesId: string }
  | { tipo: "ESTUDIANTE"; estudianteId: string; iesId: string };
export interface Usuario {
  id: string;
  sesionId: string;
  email: string;
  nombre: string;
  rol: Rol;
  alcance: Alcance;
  permisos: Permiso[];
}

export const passwordChecks = {
  length: (value: string) => value.length >= 8,
  upper: (value: string) => /[A-Z]/.test(value),
  lower: (value: string) => /[a-z]/.test(value),
  number: (value: string) => /\d/.test(value),
  symbol: (value: string) => /[^A-Za-z0-9\s]/.test(value),
};
export function passwordScore(value: string) { return Object.values(passwordChecks).filter((check) => check(value)).length; }
export function validPassword(value: string) { return passwordScore(value) === 5; }

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
let jwt: string | null = null;
let usuario: Usuario | null = null;
let renewal: Promise<boolean> | null = null;

export class AuthError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

function baseUrl(): string {
  if (!apiUrl) throw new AuthError("Falta configurar VITE_API_URL.", 0);
  return apiUrl;
}

async function errorFrom(response: Response): Promise<AuthError> {
  const body = await response.clone().json().catch(() => null) as { code?: string; message?: string } | null;
  if (body?.code === "cuenta_mal_configurada") return new AuthError("Contacte al administrador.", 401, body.code);
  if (response.status === 401) return new AuthError("Correo o contraseña incorrectos, o sesión vencida.", 401, body?.code);
  if (response.status === 403) return new AuthError("No tiene permiso para realizar esta acción.", 403, body?.code);
  if (response.status === 404) return new AuthError("No encontrado.", 404, body?.code);
  if (response.status === 429) return new AuthError("Demasiados intentos. Espere e inténtelo de nuevo.", 429, body?.code);
  return new AuthError(body?.message ?? "No se pudo completar la solicitud.", response.status, body?.code);
}

export async function renovarToken(): Promise<boolean> {
  if (renewal) return renewal;
  renewal = (async () => {
    const response = await fetch(`${baseUrl()}/auth/token`, { credentials: "include" });
    if (!response.ok) { jwt = null; usuario = null; return false; }
    const body = await response.json() as { token?: unknown };
    if (typeof body.token !== "string" || !body.token) { jwt = null; usuario = null; return false; }
    jwt = body.token;
    return true;
  })().finally(() => { renewal = null; });
  return renewal;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("La ruta de API debe ser relativa.");
  if (!jwt && !(await renovarToken())) throw new AuthError("Inicie sesión para continuar.", 401);
  const call = () => fetch(`${baseUrl()}${path}`, {
    ...init,
    credentials: "omit",
    headers: { ...Object.fromEntries(new Headers(init.headers)), Authorization: `Bearer ${jwt}` },
  });
  let response = await call();
  if (response.status === 401) {
    const body = await response.clone().json().catch(() => null) as { code?: string } | null;
    if (body?.code === "cuenta_mal_configurada") throw await errorFrom(response);
    if (!(await renovarToken())) throw new AuthError("La sesión venció. Inicie sesión de nuevo.", 401);
    response = await call();
  }
  if (!response.ok) throw await errorFrom(response);
  return response;
}

export async function obtenerUsuario(): Promise<Usuario> {
  const response = await apiFetch("/auth/me");
  const body = await response.json() as Usuario;
  if (!body || !Array.isArray(body.permisos) || !body.alcance || !body.rol) throw new AuthError("Respuesta de usuario inválida.", 0);
  usuario = body;
  return body;
}

export async function login(email: string, password: string, rememberMe: boolean): Promise<Usuario> {
  const response = await fetch(`${baseUrl()}/auth/login`, {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, rememberMe }),
  });
  if (!response.ok) throw await errorFrom(response);
  if (!(await renovarToken())) throw new AuthError("No se pudo obtener la sesión.", 401);
  return obtenerUsuario();
}

export async function restaurarSesion(): Promise<Usuario | null> {
  try {
    if (!(await renovarToken())) return null;
    return await obtenerUsuario();
  } catch (error) {
    if (error instanceof AuthError && error.code === "cuenta_mal_configurada") throw error;
    jwt = null; usuario = null; return null;
  }
}

export async function logout(): Promise<void> {
  try { await fetch(`${baseUrl()}/auth/logout`, { method: "POST", credentials: "include" }); }
  finally { jwt = null; usuario = null; }
}

export function usuarioActual(): Usuario | null { return usuario; }
export function tienePermiso(permiso: Permiso, actual: Usuario | null = usuario): boolean { return !!actual?.permisos.includes(permiso); }
