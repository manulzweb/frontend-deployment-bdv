import { httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";
import { z } from "zod";

export const actionLabels = {
  CREATE: "Creación", UPDATE: "Actualización", SOFT_DELETE: "Eliminación lógica",
  STATUS_CHANGE: "Cambio de estado", PROMOTION: "Promoción", PERIOD_REOPEN: "Reapertura de periodo",
  EVIDENCE_UPLOAD: "Carga de evidencia", REPORT_EXPORT: "Exportación de reporte",
} as const;

const auditEntrySchema = z.object({
  id: z.string(),
  userId: z.string(),
  userRole: z.string(),
  entity: z.string(),
  entityId: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  action: z.enum(Object.keys(actionLabels) as (keyof typeof actionLabels)[]),
  iesId: z.string().nullable(),
  studentId: z.string().nullable(),
  reason: z.string().nullable(),
  sourceIp: z.string().nullable(),
  oldValue: z.unknown(),
  newValue: z.unknown(),
});

export type AuditEntry = z.infer<typeof auditEntrySchema>;

export interface AuditQuery {
  page: number;
  limit: number;
  action?: keyof typeof actionLabels;
  userId?: string;
  entity?: string;
  entityId?: string;
  iesId?: string;
  studentId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export async function listAuditEntries(query: AuditQuery, signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, String(value));
  }
  const body = await httpClient.get<unknown>(`/audit-entries?${params}`, { signal });
  return parsePage(auditEntrySchema, body, "bitácora");
}
