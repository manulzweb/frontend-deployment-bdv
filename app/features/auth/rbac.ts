import { matchPath } from "react-router";
import type { Rol, Usuario } from "./schemas";

/**
 * Navegación y alcance del frontend.
 *
 * Las vistas no se filtran por permisos: el panel muestra todas las secciones a
 * cualquier usuario con sesión. El backend sigue autorizando cada llamada.
 */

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

export interface ItemNavegacion {
  label: string;
  icon: string;
  to: string;
  end?: boolean;
}

export const NAVEGACION: readonly ItemNavegacion[] = [
  { label: "Inicio", icon: "home", to: "/" },
  { label: "Admisiones", icon: "admissions", to: "/admisiones" },
  { label: "Estudiantes", icon: "students", to: "/estudiantes" },
  { label: "Beneficiarios", icon: "beneficiaries", to: "/beneficiarios", end: false },
  { label: "Seguimiento", icon: "tracking", to: "/seguimiento" },
  { label: "Plan de condonación", icon: "forgiveness", to: "/plan-de-condonacion" },
  { label: "Reportes", icon: "reports", to: "/reportes" },
];

export const NAVEGACION_ADMIN: readonly ItemNavegacion[] = [
  { label: "Instituciones", icon: "institutions", to: "/instituciones", end: false },
  { label: "Periodos", icon: "periods", to: "/periods" },
  { label: "Usuarios", icon: "students", to: "/usuarios", end: false },
  { label: "Bitácora", icon: "reports", to: "/bitacora" },
  { label: "Configuración", icon: "settings", to: "/configuracion" },
];

// El login de Jandy usa este nombre para validar el destino de retorno.
export function puedeNavegar(usuario: Usuario | null, destino: string): boolean {
  const destinos = [
    ...NAVEGACION, ...NAVEGACION_ADMIN,
    { to: "/instituciones/:id/programas" }, { to: "/instituciones/:id/modelo" },
    { to: "/beneficiarios/cargar-excel" },
  ];
  return !!usuario && !destino.includes("\\") && destinos.some(({ to }) => matchPath(to, destino));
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
