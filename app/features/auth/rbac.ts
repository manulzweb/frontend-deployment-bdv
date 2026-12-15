import type { Permiso, Rol, Usuario } from "./schemas";

/**
 * RBAC del frontend (BDV-021).
 *
 * Decide QUÉ ve y a qué navega cada usuario según los permisos que el backend
 * devuelve en `/auth/me`. Nunca deduce permisos a partir del rol. El backend
 * sigue siendo la autoridad: estas reglas solo ocultan lo que no se puede usar.
 */

/** Requisito de acceso: basta con tener UNO de los permisos. Lista vacía = cualquier usuario con sesión. */
export type Requisito = readonly Permiso[];

export function tienePermiso(usuario: Usuario | null, permiso: Permiso): boolean {
  return !!usuario?.permisos.includes(permiso);
}

export function cumple(usuario: Usuario | null, requisito: Requisito): boolean {
  if (!usuario) return false;
  return requisito.length === 0 || requisito.some((permiso) => usuario.permisos.includes(permiso));
}

/** Regla 12: el Admin ve todo, el Operador solo su IES y el Estudiante solo la suya. */
export function puedeVerIes(usuario: Usuario | null, iesId: string): boolean {
  if (!usuario) return false;
  if (usuario.alcance.tipo === "GLOBAL") return true;
  return usuario.alcance.iesId === iesId;
}

export function iesDelUsuario(usuario: Usuario | null): string | null {
  if (!usuario || usuario.alcance.tipo === "GLOBAL") return null;
  return usuario.alcance.iesId;
}

/** Rutas protegidas y el permiso que exige cada una (la más específica primero). */
export const REGLAS_RUTA: ReadonlyArray<{ prefijo: string; requisito: Requisito }> = [
  { prefijo: "/usuarios", requisito: ["usuarios:gestionar"] },
  { prefijo: "/instituciones", requisito: ["ies:configurar", "modelo:configurar"] },
  { prefijo: "/estudiantes", requisito: ["estudiantes:gestionar"] },
  { prefijo: "/beneficiarios", requisito: ["estudiantes:gestionar"] },
  { prefijo: "/periods", requisito: ["ies:configurar", "periodo:cierre:solicitar", "periodo:cierre:aprobar", "periodo:reabrir"] },
];

export function requisitoDeRuta(pathname: string): Requisito | null {
  // El Inicio (/) solo exige sesión; se compara exacto para no cubrir todo el panel.
  if (pathname === "/") return [];
  const regla = REGLAS_RUTA.find(({ prefijo }) => pathname === prefijo || pathname.startsWith(`${prefijo}/`));
  return regla?.requisito ?? null;
}

export function puedeNavegar(usuario: Usuario | null, pathname: string): boolean {
  const requisito = requisitoDeRuta(pathname);
  // Una ruta sin regla dentro del panel no se abre: se deniega por defecto.
  return requisito !== null && cumple(usuario, requisito);
}

export interface ItemNavegacion {
  label: string;
  icon: string;
  to?: string;
  end?: boolean;
  requisito: Requisito;
}

export const NAVEGACION: readonly ItemNavegacion[] = [
  { label: "Inicio", icon: "home", to: "/", requisito: [] },
  { label: "Entrevistas", icon: "interviews", requisito: ["ficha:registrar", "ficha:revisar"] },
  { label: "Admisiones", icon: "admissions", requisito: ["estudiantes:gestionar"] },
  { label: "Estudiantes", icon: "students", to: "/estudiantes", requisito: ["estudiantes:gestionar"] },
  { label: "Beneficiarios", icon: "beneficiaries", to: "/beneficiarios", end: false, requisito: ["estudiantes:gestionar"] },
  { label: "Seguimiento", icon: "tracking", requisito: ["ficha:registrar", "ficha:revisar"] },
  { label: "Plan de condonación", icon: "forgiveness", requisito: ["plan:editar", "plan:aprobar", "plan:actividades:registrar"] },
  { label: "Reportes", icon: "reports", requisito: ["reportes:ver"] },
];

export const NAVEGACION_ADMIN: readonly ItemNavegacion[] = [
  { label: "Instituciones", icon: "institutions", to: "/instituciones", end: false, requisito: ["ies:configurar", "modelo:configurar"] },
  { label: "Periodos", icon: "periods", to: "/periods", requisito: ["ies:configurar", "periodo:cierre:solicitar", "periodo:cierre:aprobar", "periodo:reabrir"] },
  { label: "Usuarios", icon: "students", to: "/usuarios", end: false, requisito: ["usuarios:gestionar"] },
  { label: "Bitácora", icon: "reports", requisito: ["bitacora:ver"] },
  { label: "Configuración", icon: "settings", requisito: ["ies:configurar"] },
];

export function navegacionPermitida(usuario: Usuario | null, items: readonly ItemNavegacion[]): ItemNavegacion[] {
  return items.filter((item) => cumple(usuario, item.requisito));
}

export const ETIQUETA_ROL: Record<Rol, string> = {
  ADMIN: "Administrador",
  SUPERVISOR: "Supervisor",
  OPERADOR: "Operador IES",
  ESTUDIANTE: "Estudiante",
};

export function iniciales(nombre: string): string {
  return nombre.trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]?.toUpperCase() ?? "").join("") || "?";
}
