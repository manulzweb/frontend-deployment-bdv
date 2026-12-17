import { httpClient } from "~/shared/api/httpClient";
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
} as const;

export type AuditAction = keyof typeof actionLabels;

export const entityLabels: Record<string, string> = {
  IES: "Institución",
  USER: "Usuario",
  STUDENT: "Beneficiario",
  PROGRAM: "Programa",
  PERIOD: "Periodo académico",
  GRADING_MODEL: "Modelo de calificación",
  BENEFICIARY: "Beneficiario",
  AUDIT: "Bitácora",
  ACADEMIC_PERIOD: "Periodo académico",
  ACADEMIC_PROGRAM: "Programa",
  PERIOD_IES: "Periodo por institución",
  ACADEMIC_PERIOD_IES: "Periodo por institución",
  GRADING_MODEL_VERSION: "Versión de modelo",
  GRADING_MODEL_ASSIGNMENT: "Asignación de modelo",
};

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
