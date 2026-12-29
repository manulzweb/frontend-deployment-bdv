import {
  Award, BadgeCheck, BellRing, Building2, CalendarRange, ChartNoAxesColumn, ClipboardCheck, ClipboardList, FileSpreadsheet, GraduationCap, House, ScrollText, Settings, SlidersHorizontal, Sprout, UserCog,
  type LucideIcon,
} from "lucide-react";
import { puedeNavegar } from "~/features/auth/rbac";
import { matchPath } from "react-router";
import type { Usuario } from "~/features/auth/schemas";

export interface NavItem {
  label: string;
  /** Short label for the mobile tab bar. */
  short?: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
  /** Words the command palette also matches. */
  keywords?: string[];
}

export interface NavSection { title: string; items: NavItem[] }

// Only sections with a real screen and endpoints in openapi.json. Entrevistas is gone for good.
export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Programa",
    items: [
      { label: "Inicio", to: "/", icon: House, end: true, keywords: ["dashboard", "resumen", "tablero"] },
      { label: "Estudiantes", to: "/estudiantes", icon: GraduationCap, keywords: ["becarios", "directorio"] },
      { label: "Beneficiarios", to: "/beneficiarios", icon: BadgeCheck, keywords: ["registrar", "excel", "importar"] },
      { label: "Mi seguimiento", short: "Notas", to: "/mi-seguimiento", icon: ChartNoAxesColumn, keywords: ["notas", "cortes", "promoción", "plan de mejora"] },
      { label: "Autorreporte", short: "Reporte", to: "/autorreporte", icon: ClipboardList, keywords: ["autorreporte", "encuesta", "bienestar", "formulario"] },
      { label: "Autorreportes", to: "/autorreportes", icon: ClipboardList, keywords: ["autorreporte", "tendencia", "bienestar", "encuesta", "respuestas", "exportar"] },
      { label: "Plan de condonación", short: "Plan", to: "/plan-condonacion", icon: Sprout, keywords: ["condonación", "plan", "actividades", "horas"] },
      { label: "Alertas", to: "/alertas", icon: BellRing, keywords: ["alertas", "riesgo", "acciones", "seguimiento"] },
    ],
  },
  {
    title: "Gestión académica",
    items: [
      { label: "Instituciones", short: "IES", to: "/instituciones", icon: Building2, keywords: ["ies", "universidades", "programas"] },
      { label: "Plantilla de modelo", short: "Plantillas", to: "/modelos", icon: SlidersHorizontal, keywords: ["notas", "cortes", "pesos", "escala"] },
      { label: "Periodos académicos", short: "Periodos", to: "/periodos", icon: CalendarRange, keywords: ["cierre", "plazos", "calendario"] },
      { label: "Promociones", to: "/promociones", icon: Award, keywords: ["promociones", "semestre", "graduación", "excepciones"] },
      { label: "Reportes", to: "/reportes", icon: FileSpreadsheet, keywords: ["excel", "exportaciones", "descargas"] },
      { label: "Cierre de fichas", short: "Cierres", to: "/cierres", icon: ClipboardCheck, keywords: ["fichas", "seguimiento", "aprobar", "devolver", "cortes"] },
    ],
  },
  {
    title: "Administración",
    items: [
      { label: "Configuración", to: "/configuracion", icon: Settings, keywords: ["ajustes", "riesgo", "calificaciones", "modelos", "autorreportes", "cuestionario"] },
      { label: "Usuarios y permisos", short: "Usuarios", to: "/usuarios", icon: UserCog, keywords: ["roles", "cuentas"] },
      { label: "Bitácora", to: "/bitacora", icon: ScrollText, keywords: ["auditoría", "cambios", "historial"] },
    ],
  },
];

export function visibleSections(usuario: Usuario | null): NavSection[] {
  return NAV_SECTIONS
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => puedeNavegar(usuario, item.to)),
    }))
    .filter((section) => section.items.length > 0);
}

/** Tabs for one-handed use: the four most frequent destinations; the rest live under "Más". */
const TAB_ITEMS = ["/", "/estudiantes", "/periodos", "/instituciones"];
const STUDENT_TAB_ITEMS = ["/", "/mi-seguimiento", "/autorreporte", "/plan-condonacion"];
export const tabItems = (usuario: Usuario | null) => (usuario?.rol === "ESTUDIANTE" ? STUDENT_TAB_ITEMS : TAB_ITEMS);

const EXTRA_CRUMBS: Array<{ pattern: string; trail: string[] }> = [
  { pattern: "/beneficiarios/cargar-excel", trail: ["Beneficiarios", "Cargar Excel"] },
  { pattern: "/instituciones/:id/programas", trail: ["Instituciones", "Programas"] },
  { pattern: "/instituciones/:id/modelo", trail: ["Instituciones", "Modelo de calificación"] },
  { pattern: "/modelos/:id", trail: ["Plantillas de modelo de calificaciones", "Detalle"] },
  { pattern: "/configuracion/riesgo", trail: ["Configuración", "Motor de riesgo"] },
  { pattern: "/configuracion/calificaciones", trail: ["Configuración", "Modelos de calificación"] },
  { pattern: "/configuracion/autorreportes", trail: ["Configuración", "Formulario de autorreporte"] },
  { pattern: "/sesiones", trail: ["Sesiones abiertas"] },
  { pattern: "/ayuda", trail: ["Ayuda"] },
];

export interface Crumb { label: string; to?: string }

/** Contextual breadcrumbs for the current path. */
export function breadcrumbsFor(pathname: string): Crumb[] {
  const all = NAV_SECTIONS.flatMap((section) => section.items);
  const extra = EXTRA_CRUMBS.find(({ pattern }) => matchPath(pattern, pathname));
  if (extra) {
    const [first, ...rest] = extra.trail;
    const parent = all.find((item) => item.label.startsWith(first));
    return [{ label: first, to: parent?.to }, ...rest.map((label) => ({ label }))];
  }
  const current = all.find((item) => (item.end ? pathname === item.to : matchPath(`${item.to}/*`, pathname)));
  return current ? [{ label: current.label }] : [];
}
