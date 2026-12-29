import { matchPath } from "react-router";
import type { Permiso, Rol, Usuario } from "./schemas";

/** Permiso explícito concedido al usuario actual. */
export function tienePermiso(usuario: Usuario | null, permiso: Permiso): boolean {
  return !!usuario?.permisos.includes(permiso);
}

/** El Supervisor tiene alcance global de consulta y revisión sin acciones destructivas. */
export function esSupervisor(usuario: Usuario | null): boolean {
  return usuario?.rol === "SUPERVISOR";
}

/** El Supervisor y el Estudiante nunca pueden eliminar, anular ni desactivar registros. */
export function puedeEliminar(usuario: Usuario | null): boolean {
  return !!usuario && !esSupervisor(usuario) && usuario.rol !== "ESTUDIANTE";
}

/** Regla 12: el Admin y el Supervisor ven todas las IES; el Operador solo la suya y el Estudiante no accede a IES. */
export function puedeVerIes(usuario: Usuario | null, iesId: string): boolean {
  if (!usuario || usuario.alcance.tipo === "ESTUDIANTE") return false;
  if (usuario.alcance.tipo === "GLOBAL") return true;
  return usuario.alcance.iesId === iesId;
}

/** El operador delegado asigna versiones publicadas a su IES. El catálogo es global. */
export function puedeEditarCatalogo(usuario: Usuario | null) {
  return usuario?.rol === "ADMIN" && tienePermiso(usuario, "modelo:configurar");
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

export const NAVEGACION: readonly ItemNavegacion[] = [
  { label: "Inicio", icon: "home", to: "/" },
  { label: "Estudiantes", icon: "students", to: "/estudiantes" },
  { label: "Beneficiarios", icon: "beneficiaries", to: "/beneficiarios", end: false },
  { label: "Autorreporte", icon: "self-report", to: "/autorreporte" },
  { label: "Autorreportes", icon: "self-report", to: "/autorreportes" },
  { label: "Plan de condonación", icon: "condonation-plans", to: "/plan-condonacion" },
  { label: "Alertas", icon: "alerts", to: "/alertas" },
  { label: "Reportes", icon: "reports", to: "/reportes" },
  { label: "Promociones", icon: "promotions", to: "/promociones" },
  { label: "Cierre de fichas", icon: "closures", to: "/cierres" },
];

export const NAVEGACION_ADMIN: readonly ItemNavegacion[] = [
  { label: "Instituciones", icon: "institutions", to: "/instituciones", end: false },
  { label: "Plantillas de modelo de calificaciones", icon: "grading", to: "/modelos", end: false },
  { label: "Periodos", icon: "periods", to: "/periodos" },
  { label: "Usuarios", icon: "users", to: "/usuarios", end: false },
  { label: "Bitácora", icon: "audit", to: "/bitacora" },
];

const ESTUDIANTE_RUTAS = ["/", "/ayuda", "/sesiones", "/mi-seguimiento", "/autorreporte", "/plan-condonacion", "/periodos"];

// El login de Jandy usa este nombre para validar el destino de retorno.
export function puedeNavegar(usuario: Usuario | null, destino: string): boolean {
  if (!usuario || destino.includes("\\") || destino.startsWith("//")) return false;
  if (usuario.rol === "ESTUDIANTE" && !ESTUDIANTE_RUTAS.some(path => matchPath(path, destino))) return false;
  if (matchPath("/configuracion/riesgo", destino)) {
    return usuario.rol === "ADMIN" && usuario.alcance.tipo === "GLOBAL" && usuario.permisos.includes("ies:configurar");
  }
  if (matchPath("/configuracion/autorreportes", destino)) {
    return usuario.rol === "ADMIN" && tienePermiso(usuario, "autorreporte:configurar");
  }
  if (matchPath("/configuracion", destino) || matchPath("/configuracion/calificaciones", destino)) {
    return true;
  }
  if (matchPath("/mi-seguimiento", destino) && usuario.rol !== "ESTUDIANTE") return false;
  const studentAccess = usuario.permisos.includes("estudiantes:gestionar") ? "estudiantes:gestionar" : "estudiantes:consultar";
  const required: Record<string, Permiso> = {
    "/estudiantes": studentAccess,
    "/alertas": "estudiantes:consultar",
    "/autorreporte": "autorreporte:diligenciar",
    "/autorreportes": "reportes:ver",
    "/reportes": "exportar",
    "/usuarios": "usuarios:gestionar",
    "/bitacora": "bitacora:ver",
    "/beneficiarios": studentAccess,
    "/beneficiarios/cargar-excel": "estudiantes:gestionar",
  };
  for (const [path, permission] of Object.entries(required)) {
    if (matchPath(path, destino) && !tienePermiso(usuario, permission)) return false;
  }
  if ((matchPath("/modelos", destino) || matchPath("/modelos/:id", destino)) && !puedeEditarCatalogo(usuario) && !esSupervisor(usuario)) {
    return false;
  }
  if ((matchPath("/instituciones", destino) || matchPath("/instituciones/:id/*", destino)) && usuario.rol === "ESTUDIANTE") {
    return false;
  }
  const periods: Permiso[] = ["ies:configurar", "periodo:cierre:aprobar", "periodo:cierre:solicitar"];
  // El supervisor y el estudiante consultan el calendario sin acciones.
  if (matchPath("/periodos", destino) && !esSupervisor(usuario) && usuario.rol !== "ESTUDIANTE" && !periods.some((permiso) => tienePermiso(usuario, permiso))) return false;
  const plans: Permiso[] = ["plan:aprobar", "plan:editar", "plan:actividades:registrar"];
  if (matchPath("/plan-condonacion", destino) && !plans.some((permiso) => tienePermiso(usuario, permiso))) return false;
  // El operador solicita el cierre, el administrador lo revisa y el supervisor lo consulta en solo lectura.
  const closures: Permiso[] = ["ficha:registrar", "ficha:revisar", "reportes:ver"];
  if (matchPath("/cierres", destino) && (usuario.rol === "ESTUDIANTE" || !closures.some((permiso) => tienePermiso(usuario, permiso)))) return false;
  const promotions: Permiso[] = ["promocion:ejecutar", "promocion:aprobar-excepcion", "reportes:ver"];
  if (matchPath("/promociones", destino) && (usuario.rol === "ESTUDIANTE" || !promotions.some((permiso) => tienePermiso(usuario, permiso)))) return false;
  // Students also hold reports:view, but they only see their own self-reports, in /autorreporte.
  if (matchPath("/autorreportes", destino)
    && !(usuario.rol !== "ESTUDIANTE" && tienePermiso(usuario, "reportes:ver") && tienePermiso(usuario, "exportar"))) return false;
  const institution = matchPath("/instituciones/:id/*", destino)?.params.id;
  if (institution && !puedeVerIes(usuario, institution)) return false;
  const destinos = [
    ...NAVEGACION, ...NAVEGACION_ADMIN,
    { to: "/instituciones/:id/programas" }, { to: "/instituciones/:id/modelo" },
    { to: "/beneficiarios/cargar-excel" }, { to: "/modelos/:id" }, { to: "/ayuda" }, { to: "/mi-seguimiento" }, { to: "/sesiones" },
  ];
  return destinos.some(({ to }) => to && matchPath(to, destino));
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
