import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import { cached } from "~/shell/data";
import {
  alertActionItemSchema,
  alertHistoryItemSchema,
  alertItemSchema,
  closeAlertPayloadSchema,
  createAlertActionPayloadSchema,
  updateAlertActionPayloadSchema,
  type AlertActionItem,
  type AlertItem,
  type CloseAlertPayload,
  type CreateAlertActionPayload,
  type FollowUpStatus,
  type UpdateAlertActionPayload,
} from "../schemas/alertSchemas";

export interface ListAlertsQuery {
  page?: number;
  limit?: number;
  iesId?: string;
  status?: FollowUpStatus;
}

export interface ListAlertActionsBoardQuery {
  page?: number;
  limit?: number;
  iesId?: string;
  status?: FollowUpStatus;
  overdue?: "true" | "false";
}

const enc = encodeURIComponent;

export const alertService = {
  /** Paginated alerts (`GET /alerts`), filtering by status (`OPEN`/`CLOSED`) and IES. */
  async listAlerts(query: ListAlertsQuery = {}, signal?: AbortSignal) {
    const params = new URLSearchParams({
      page: String(query.page ?? 1),
      limit: String(query.limit ?? 20),
    });
    if (query.status) params.set("status", query.status);
    if (query.iesId?.trim()) params.set("iesId", query.iesId.trim());
    const body = await httpClient.get<unknown>(`/alerts?${params}`, { signal });
    return parsePage(alertItemSchema, body, "las alertas");
  },

  /**
   * Open alert of a student for a self-report not submitted, or null. The API does not filter by student nor by type,
   * so the open alerts of the institution are read once and shared (`cached`).
   */
  async missingSelfReportAlert(beneficiaryId: string, iesId = ""): Promise<AlertItem | null> {
    const alerts = await cached(`open-alerts:${iesId}`, () =>
      fetchAllPages("/alerts", alertItemSchema, "las alertas", { status: "OPEN", iesId }));
    // Oldest first in the API: the last one is the current one.
    return alerts.filter((alert) => alert.beneficiaryId === beneficiaryId && alert.alertType === "SELF_REPORT_MISSING").at(-1) ?? null;
  },

  /** Chronological risk/status history of an alert (`GET /alerts/:id/history`). */
  async getAlertHistory(alertId: string, query: { page?: number; limit?: number } = {}, signal?: AbortSignal) {
    const params = new URLSearchParams({
      page: String(query.page ?? 1),
      limit: String(query.limit ?? 50),
    });
    const body = await httpClient.get<unknown>(`/alerts/${enc(alertId)}/history?${params}`, { signal });
    return parsePage(alertHistoryItemSchema, body, "el historial de la alerta");
  },

  /** Follow-up actions attached to a specific alert (`GET /alerts/:id/actions`). */
  async listAlertActions(alertId: string, query: { page?: number; limit?: number } = {}, signal?: AbortSignal) {
    const params = new URLSearchParams({
      page: String(query.page ?? 1),
      limit: String(query.limit ?? 50),
    });
    const body = await httpClient.get<unknown>(`/alerts/${enc(alertId)}/actions?${params}`, { signal });
    return parsePage(alertActionItemSchema, body, "las acciones de seguimiento");
  },

  /** Global or IES-scoped board of alert follow-up actions (`GET /alert-actions`). */
  async listAllAlertActions(query: ListAlertActionsBoardQuery = {}, signal?: AbortSignal) {
    const params = new URLSearchParams({
      page: String(query.page ?? 1),
      limit: String(query.limit ?? 20),
    });
    if (query.status) params.set("status", query.status);
    if (query.overdue !== undefined) params.set("overdue", query.overdue);
    if (query.iesId?.trim()) params.set("iesId", query.iesId.trim());
    const body = await httpClient.get<unknown>(`/alert-actions?${params}`, { signal });
    return parsePage(alertActionItemSchema, body, "el tablero de acciones");
  },

  /** Closes an open alert with a mandatory reason (`POST /alerts/:id/close`, returns HTTP 200). */
  async closeAlert(alertId: string, payload: CloseAlertPayload): Promise<AlertItem> {
    const valid = closeAlertPayloadSchema.parse(payload);
    const body = await httpClient.post<unknown>(`/alerts/${enc(alertId)}/close`, valid);
    const parsed = alertItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(0, "La respuesta del cierre de alerta no tiene el formato esperado.", parsed.error.issues);
    }
    return parsed.data;
  },

  /** Adds a follow-up action to an open alert (`POST /alerts/:id/actions`). */
  async createAlertAction(alertId: string, payload: CreateAlertActionPayload): Promise<AlertActionItem> {
    const valid = createAlertActionPayloadSchema.parse({
      description: payload.description,
      ...(payload.assigneeId?.trim() ? { assigneeId: payload.assigneeId.trim() } : {}),
      ...(payload.dueDate?.trim() ? { dueDate: payload.dueDate.trim() } : {}),
    });
    const body = await httpClient.post<unknown>(`/alerts/${enc(alertId)}/actions`, valid);
    const parsed = alertActionItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(0, "La acción creada no tiene el formato esperado.", parsed.error.issues);
    }
    return parsed.data;
  },

  /** Updates description, assignee, due date, or status (`OPEN`/`CLOSED`) of an alert action. */
  async updateAlertAction(
    alertId: string,
    actionId: string,
    payload: UpdateAlertActionPayload,
  ): Promise<AlertActionItem> {
    const valid = updateAlertActionPayloadSchema.parse(payload);
    const body = await httpClient.patch<unknown>(
      `/alerts/${enc(alertId)}/actions/${enc(actionId)}`,
      valid,
    );
    const parsed = alertActionItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(0, "La acción actualizada no tiene el formato esperado.", parsed.error.issues);
    }
    return parsed.data;
  },
};
