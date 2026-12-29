import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, MAX_PAGE_LIMIT } from "~/shared/api/pagination";
import { riskService, type RiskAssessment, type RiskDimension } from "~/modules/risk/services/riskService";
import type { WellbeingDimension, WellbeingIndicatorKey } from "~/modules/follow-ups/services/trackingRecordService";

/** The part of `GET /tracking-records` needed to ask for the history of each cutoff. */
const gradedRecordSchema = z.object({
  id: z.string(),
  periodId: z.string(),
  periodCode: z.string(),
  components: z.array(z.object({ id: z.string(), position: z.number().int() })),
  cutoffGrades: z.array(z.object({ id: z.string(), componentId: z.string() })),
});
export type GradedRecord = z.infer<typeof gradedRecordSchema>;

/** Limits of the grades of a record. The list of records does not carry them. */
const scaleSchema = z.object({ gradingModel: z.object({ scaleMin: z.number(), scaleMax: z.number() }) });
export type GradeScale = z.infer<typeof scaleSchema>["gradingModel"];

const snapshotSchema = z.object({
  grade: z.number().nullable(),
  cumulativeGrade: z.number().nullable(),
  progressPct: z.number().nullable(),
  gradedOn: z.string().nullable(),
  notGraded: z.boolean(),
  notGradedReason: z.string().nullable(),
  notes: z.string().nullable(),
  status: z.enum(["DRAFT", "SUBMITTED"]),
});
export type GradeSnapshot = z.infer<typeof snapshotSchema>;

const gradeEntrySchema = z.object({
  id: z.string(),
  changedByName: z.string().nullable(),
  changedAt: z.string(),
  /** Only corrections of a submitted cutoff carry a reason. */
  reason: z.string().nullable(),
  previousValue: snapshotSchema.nullable(),
  newValue: snapshotSchema.nullable(),
});
export type GradeEntry = z.infer<typeof gradeEntrySchema>;
export type GradeChange = GradeEntry & { cutoffLabel: string };

const wellbeingEntrySchema = z.object({
  id: z.string(),
  periodId: z.string(),
  cycle: z.number().int(),
  dimension: z.enum(["WELLBEING", "LIFE_PROJECT"]),
  /** A catalog key, or the original name on rows registered before the catalog. */
  indicator: z.string(),
  scale: z.enum(["LEVEL", "NUMERIC"]).nullable(),
  value: z.union([z.string(), z.number()]),
  notes: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type WellbeingEntry = z.infer<typeof wellbeingEntrySchema>;

/** Empty text means no filter. `from` and `to` are `YYYY-MM-DD`: the backend reads them as whole days in Colombia. */
export interface WellbeingFilters {
  periodId: string;
  dimension: WellbeingDimension | "";
  indicator: WellbeingIndicatorKey | "";
  from: string;
  to: string;
}

const enc = encodeURIComponent;

export const historyService = {
  /** Tracking records of a beneficiary, newest period first. */
  async gradedRecords(beneficiaryId: string, signal?: AbortSignal): Promise<GradedRecord[]> {
    const records = await fetchAllPages("/tracking-records", gradedRecordSchema, "las fichas de seguimiento", { beneficiaryId }, signal);
    return records.sort((a, b) => b.periodCode.localeCompare(a.periodCode));
  },

  /** Null when it cannot be read: the chart then takes its limits from the grades. */
  async gradeScale(recordId: string, signal?: AbortSignal): Promise<GradeScale | null> {
    const body = await httpClient.get<unknown>(`/tracking-records/${enc(recordId)}`, { signal }).catch(() => null);
    return scaleSchema.safeParse(body).data?.gradingModel ?? null;
  },

  /** Every grade change of a record, newest first. The backend answers per cutoff and without pages. */
  async gradeChanges(record: GradedRecord, signal?: AbortSignal): Promise<GradeChange[]> {
    const lists = await Promise.all(record.cutoffGrades.map(async (cutoff) => {
      const body = await httpClient.get<unknown>(`/tracking-records/${enc(record.id)}/cutoff-grades/${enc(cutoff.id)}/history`, { signal });
      const parsed = z.object({ entries: z.array(gradeEntrySchema) }).safeParse(body);
      if (!parsed.success) throw new ApiError(0, "La respuesta del historial de notas no tiene el formato esperado.", parsed.error.issues);
      const position = record.components.find((component) => component.id === cutoff.componentId)?.position;
      const cutoffLabel = record.components.length === 1 || position === undefined ? "Nota" : `Corte ${position}`;
      return parsed.data.entries.map((entry) => ({ ...entry, cutoffLabel }));
    }));
    return lists.flat().sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  },

  /** Every indicator, newest registration first; needs `bienestar:ver`. */
  wellbeing: (beneficiaryId: string, filters: WellbeingFilters, signal?: AbortSignal): Promise<WellbeingEntry[]> =>
    fetchAllPages(`/beneficiaries/${enc(beneficiaryId)}/wellbeing-indicators`, wellbeingEntrySchema, "el historial de bienestar", { ...filters }, signal),

  /** Every assessment, newest first. */
  async risk(beneficiaryId: string, filters: { periodId?: string; dimension?: RiskDimension }, signal?: AbortSignal): Promise<RiskAssessment[]> {
    const items: RiskAssessment[] = [];
    for (let page = 1; ; page++) {
      const { data, meta } = await riskService.history(beneficiaryId, { ...filters, page, limit: MAX_PAGE_LIMIT }, signal);
      items.push(...data);
      if (!meta.hasNext) return items;
    }
  },
};
