import { httpClient, maskUuids } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";
import { z } from "zod";

export const actionLabels = {
  CREATE: "Creación",
  UPDATE: "Actualización",
  SOFT_DELETE: "Eliminación lógica",
  STATUS_CHANGE: "Cambio de estado",
  PROMOTION: "Promoción",
  PERIOD_REOPEN: "Reapertura de periodo",
  EVIDENCE_UPLOAD: "Carga de evidencia",
  REPORT_EXPORT: "Exportación de reporte",
  REPORT_DOWNLOAD: "Descarga de reporte",
  EVIDENCE_DOWNLOAD: "Descarga de evidencia",
} as const;

export type AuditAction = keyof typeof actionLabels;

export const entityLabels: Record<string, string> = {
  IES: "Institución",
  USER: "Usuario",
  STUDENT: "Estudiante",
  PROGRAM: "Programa",
  PERIOD: "Periodo académico",
  GRADING_MODEL: "Modelo de calificación",
  BENEFICIARY: "Estudiante",
  AUDIT: "Bitácora",
  ACADEMIC_PERIOD: "Periodo académico",
  ACADEMIC_PERIODS: "Periodo académico",
  ACADEMIC_PROGRAM: "Programa",
  PERIOD_IES: "Periodo por institución",
  ACADEMIC_PERIOD_IES: "Periodo por institución",
  PERIOD_IES_CONFIGS: "Periodo por institución",
  GRADING_MODELS: "Modelo de calificación",
  GRADING_MODEL_VERSION: "Versión de modelo",
  GRADING_MODEL_VERSIONS: "Versión de modelo",
  GRADING_MODEL_ASSIGNMENT: "Asignación de modelo",
  IES_GRADING_MODELS: "Asignación de modelo",
  TRACKING_RECORDS: "Seguimiento académico",
  CUTOFF_GRADES: "Nota",
  ENGLISH_RECORDS: "Registro de inglés",
  SELF_REPORTS: "Autorreporte",
  SELF_REPORT_FORMS: "Formulario de autorreporte",
  CONDONATION_PLAN: "Plan de condonación",
  CONDONATION_PLANS: "Plan de condonación",
};

/** Reasons the backend writes by itself, in English; a reason typed by a user is shown as written. */
const REASON_LABELS: Record<string, string> = {
  "first activity execution recorded.": "Se registró la primera actividad ejecutada del plan.",
  "password reset": "Restablecimiento de contraseña",
};

/** The reason of the entry in Spanish, without ids; `fallback` when it has none. */
export function reasonLabel(reason: string | null | undefined, fallback = ""): string {
  const text = reason?.trim();
  if (!text) return fallback;
  return REASON_LABELS[text.toLowerCase()] ?? maskUuids(text);
}

/** `entity` is free text in the contract: compare names without case, `_`, `-` or spaces (AcademicPeriod = ACADEMIC_PERIOD). */
const compact = (value: string) => value.replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();
const entityLabelsCompact = new Map(Object.entries(entityLabels).map(([key, label]) => [compact(key), label]));

export function entityLabel(entity: string): string {
  return entityLabels[entity] ?? entityLabelsCompact.get(compact(entity)) ?? entity.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/^\p{L}/u, (c) => c.toUpperCase());
}

const auditEntrySchema = z.object({
  id: z.string(),
  userId: z.string(),
  userRole: z.string(),
  entity: z.string(),
  entityId: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  action: z.enum(Object.keys(actionLabels) as [AuditAction, ...AuditAction[]]),
  iesId: z.string().nullable(),
  studentId: z.string().nullable(),
  reason: z.string().nullable(),
  sourceIp: z.string().nullable(),
  oldValue: z.unknown().nullable(),
  newValue: z.unknown().nullable(),
});

export type AuditEntry = z.infer<typeof auditEntrySchema>;

export interface AuditQuery {
  page: number;
  limit: number;
  userId?: string;
  iesId?: string;
  action?: AuditAction;
  entity?: string;
  entityId?: string;
  studentId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export async function listAuditEntries(query: AuditQuery, signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const body = await httpClient.get<unknown>(`/audit-entries?${params}`, { signal });
  return parsePage(auditEntrySchema, body, "la bitácora");
}

/** Most recent records a name search covers: 20 requests of 100 records. */
export const SEARCH_LIMIT = 2000;
const SEARCH_PAGE_SIZE = 100;

/**
 * Records to search by name. The API cannot filter by the name of the entity, so the most recent
 * ones are downloaded (with the other filters applied by the server). `total` may exceed `data`.
 */
export async function listSearchableEntries(query: AuditQuery, signal?: AbortSignal) {
  const data: AuditEntry[] = [];
  for (let page = 1; ; page++) {
    const result = await listAuditEntries({ ...query, page, limit: SEARCH_PAGE_SIZE }, signal);
    data.push(...result.data);
    if (!result.meta.hasNext || data.length >= SEARCH_LIMIT) return { data, total: result.meta.total };
  }
}

const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");

/** Whether `name` contains `term`, ignoring case and accents. */
export function matchesName(name: string, term: string): boolean {
  return fold(name).includes(fold(term.trim()));
}
