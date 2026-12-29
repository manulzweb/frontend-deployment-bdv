import { z } from "zod";
import type { StatusBadgeMap } from "~/shared/components/StatusBadge";

export const FOLLOW_UP_STATUSES = ["OPEN", "CLOSED"] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export const ALERT_TYPES = [
  "RISK_ESCALATION",
  "CUTOFF_MISSING",
  "SELF_REPORT_MISSING",
  "NOT_PROMOTED",
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const MAX_ACTION_DESCRIPTION_LENGTH = 1000;
export const MAX_CLOSE_REASON_LENGTH = 500;

const id = z.string().min(1);

export const alertItemSchema = z.object({
  id,
  iesId: id,
  iesName: z.string(),
  beneficiaryId: id,
  studentName: z.string(),
  alertType: z.string(),
  reason: z.string(),
  status: z.enum(FOLLOW_UP_STATUSES),
  createdAt: z.string(),
  closedAt: z.string().nullable(),
  closingReason: z.string().nullable(),
});
export type AlertItem = z.infer<typeof alertItemSchema>;

export const alertHistoryItemSchema = z.object({
  id,
  riskAssessmentId: z.string().nullable(),
  level: z.string().nullable(),
  reason: z.string(),
  createdAt: z.string(),
});
export type AlertHistoryItem = z.infer<typeof alertHistoryItemSchema>;

export const alertActionItemSchema = z.object({
  id,
  alertId: id,
  iesId: id,
  beneficiaryId: id,
  studentName: z.string(),
  alertType: z.string(),
  description: z.string(),
  assigneeId: z.string().nullable(),
  dueDate: z.string().nullable(),
  status: z.enum(FOLLOW_UP_STATUSES),
  overdue: z.boolean(),
  createdById: id,
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AlertActionItem = z.infer<typeof alertActionItemSchema>;

export const closeAlertPayloadSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Escribe el motivo del cierre de la alerta.")
    .max(MAX_CLOSE_REASON_LENGTH, `Máximo ${MAX_CLOSE_REASON_LENGTH} caracteres.`),
});
export type CloseAlertPayload = z.infer<typeof closeAlertPayloadSchema>;

export const createAlertActionPayloadSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Describe la acción de seguimiento.")
    .max(MAX_ACTION_DESCRIPTION_LENGTH, `Máximo ${MAX_ACTION_DESCRIPTION_LENGTH} caracteres.`),
  assigneeId: z.string().trim().min(1).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida.").optional(),
});
export type CreateAlertActionPayload = z.infer<typeof createAlertActionPayloadSchema>;

export const updateAlertActionPayloadSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(1, "La descripción no puede estar vacía.")
      .max(MAX_ACTION_DESCRIPTION_LENGTH, `Máximo ${MAX_ACTION_DESCRIPTION_LENGTH} caracteres.`)
      .optional(),
    assigneeId: z.string().trim().min(1).nullable().optional(),
    dueDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida.")
      .nullable()
      .optional(),
    status: z.enum(FOLLOW_UP_STATUSES).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Envía al menos un cambio para actualizar la acción.",
  });
export type UpdateAlertActionPayload = z.infer<typeof updateAlertActionPayloadSchema>;

export const ALERT_STATUS_BADGES: StatusBadgeMap<FollowUpStatus> = {
  OPEN: { label: "Abierta", variant: "warning" },
  CLOSED: { label: "Cerrada", variant: "neutral" },
};

export const ACTION_STATUS_BADGES: StatusBadgeMap<FollowUpStatus> = {
  OPEN: { label: "Pendiente", variant: "warning" },
  CLOSED: { label: "Completada", variant: "success" },
};

export const OVERDUE_BADGES: StatusBadgeMap<"OVERDUE"> = {
  OVERDUE: { label: "Vencida", variant: "danger" },
};

const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  RISK_ESCALATION: "Escalamiento de riesgo",
  CUTOFF_MISSING: "Corte pendiente",
  SELF_REPORT_MISSING: "Autorreporte faltante",
  NOT_PROMOTED: "No promovido",
};

export function formatAlertType(raw: string): string {
  return ALERT_TYPE_LABELS[raw as AlertType] ?? raw;
}
