import { matchPath } from "react-router";
import type { Permiso, Rol, Usuario } from "./schemas";

/** Regla 12: el Admin ve todo, el Operador solo su IES y el Estudiante solo la suya. */
export function puedeVerIes(usuario: Usuario | null, iesId: string): boolean {
  if (!usuario) return false;
  if (usuario.alcance.tipo === "GLOBAL") return true;
  return usuario.alcance.iesId === iesId;
}

/** El operador delegado asigna versiones publicadas a su IES. El catálogo es global. */
export function puedeEditarCatalogo(usuario: Usuario | null) {
  return usuario?.rol === "ADMIN" && usuario.permisos.includes("modelo:configurar");
}

export function iesDelUsuario(usuario: Usuario | null): string | null {
  if (!usuario || usuario.alcance.tipo === "GLOBAL") return null;
  return usuario.alcance.iesId;
}

export interface ItemNavegacion {
  label: string;
  icon: string;
  to?: string;
  end?: boolean;
}

// Only sections with a real screen. Alerts have no screen yet.
export const NAVEGACION: readonly ItemNavegacion[] = [
  { label: "Inicio", icon: "home", to: "/" },
  { label: "Estudiantes", icon: "students", to: "/estudiantes" },
  { label: "Beneficiarios", icon: "beneficiaries", to: "/beneficiarios", end: false },
  { label: "Autorreporte", icon: "self-report", to: "/autorreporte" },
  { label: "Plan de condonación", icon: "condonation-plans", to: "/plan-condonacion" },
  { label: "Reportes", icon: "reports", to: "/reportes" },
  { label: "Cierre de fichas", icon: "closures", to: "/cierres" },
];

export const NAVEGACION_ADMIN: readonly ItemNavegacion[] = [
  { label: "Instituciones", icon: "institutions", to: "/instituciones", end: false },
  { label: "Plantillas de modelo de calificaciones", icon: "grading", to: "/modelos", end: false },
  { label: "Periodos", icon: "periods", to: "/periods" },
  { label: "Usuarios", icon: "users", to: "/usuarios", end: false },
  { label: "Bitácora", icon: "audit", to: "/bitacora" },
];

// El login de Jandy usa este nombre para validar el destino de retorno.
export function puedeNavegar(usuario: Usuario | null, destino: string): boolean {
  if (!usuario) return false;
  const required: Record<string, Permiso> = {
    "/autorreporte": "autorreporte:diligenciar",
    "/reportes": "exportar",
    "/usuarios": "usuarios:gestionar",
    "/bitacora": "bitacora:ver",
    "/beneficiarios": usuario.permisos.includes("estudiantes:gestionar") ? "estudiantes:gestionar" : "estudiantes:consultar",
    "/beneficiarios/cargar-excel": "estudiantes:gestionar",
  };
  for (const [path, permission] of Object.entries(required)) {
    if (matchPath(path, destino) && !usuario.permisos.includes(permission)) return false;
  }
  if (
    usuario.rol === "ESTUDIANTE" &&
    ["/estudiantes", "/instituciones", "/instituciones/*", "/modelos", "/modelos/*"].some((pattern) => matchPath(pattern, destino))
  ) {
    return false;
  }
  const plans: Permiso[] = ["plan:aprobar", "plan:editar", "plan:actividades:registrar"];
  if (matchPath("/plan-condonacion", destino) && !plans.some((permiso) => usuario.permisos.includes(permiso))) return false;
  // El operador solicita el cierre de sus fichas y el administrador lo revisa.
  const closures: Permiso[] = ["ficha:registrar", "ficha:revisar"];
  if (matchPath("/cierres", destino) && !closures.some((permiso) => usuario.permisos.includes(permiso))) return false;
  const institution = matchPath("/instituciones/:id/*", destino)?.params.id;
  if (institution && !puedeVerIes(usuario, institution)) return false;
  const destinos = [
    ...NAVEGACION, ...NAVEGACION_ADMIN,
    { to: "/instituciones/:id/programas" }, { to: "/instituciones/:id/modelo" },
    { to: "/beneficiarios/cargar-excel" }, { to: "/modelos/:id" }, { to: "/ayuda" },
  ];
  return !!usuario && !destino.includes("\\") && destinos.some(({ to }) => to && matchPath(to, destino));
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
