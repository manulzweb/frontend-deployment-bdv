import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";
import { CUTOFF_TYPE_LABELS, SINGLE_GRADE_LABEL } from "../constants/followUp";
import type { FollowUpPayload, GradingModelContext } from "../types/followUp.types";

const assignmentSchema = z.object({
  id: z.string(),
  iesId: z.string(),
  programId: z.string().nullable(),
  versionId: z.string(),
  fromPeriodId: z.string(),
  toPeriodId: z.string().nullable(),
});

const versionSchema = z.object({
  id: z.string(),
  model: z.object({ name: z.string(), modelType: z.enum(["SINGLE_GRADE", "CUTOFFS"]) }),
  scaleMin: z.number(),
  scaleMax: z.number(),
  decimals: z.number().int(),
  passingGrade: z.number(),
  riskThreshold: z.number().nullable(),
  tracksAttendance: z.boolean(),
  minAttendancePct: z.number().nullable(),
  tracksFailedSubjects: z.boolean(),
  maxFailedSubjects: z.number().int().nullable(),
  cutoffConfig: z.object({ gradeType: z.string() }).nullable(),
  components: z.array(
    z.object({
      name: z.string(),
      weightPct: z.number().nullable(),
      required: z.boolean(),
      position: z.number().int(),
    }),
  ),
});

/** Message for the operations not yet wired to the backend's `/tracking-records` endpoints. */
export const FOLLOW_UP_PENDING_MESSAGE =
  "El registro de seguimientos aún no está disponible en esta versión del panel.";

export const followUpService = {
  /**
   * Grading model in force for a student: the open assignment of their program
   * if the IES has one, otherwise the IES base model. `null` if none is assigned.
   */
  async getGradingModel(iesId: string, programId: string): Promise<GradingModelContext | null> {
    const assignments = await fetchAllPages(
      `/ies/${encodeURIComponent(iesId)}/grading-model-assignments`,
      assignmentSchema,
      "asignaciones de modelo",
    );
    // Newest first; an assignment without `toPeriodId` is still in force.
    const current = assignments.filter((item) => item.toPeriodId === null);
    const assignment =
      current.find((item) => item.programId === programId) ?? current.find((item) => item.programId === null);
    if (!assignment) return null;

    const body = await httpClient.get<unknown>(`/grading-model-versions/${encodeURIComponent(assignment.versionId)}`);
    const parsed = versionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(0, "La respuesta del modelo de calificación no tiene el formato esperado.", parsed.error.issues);
    }
    const version = parsed.data;
    return {
      versionId: version.id,
      modelName: version.model.name,
      modelLabel:
        version.model.modelType === "CUTOFFS"
          ? CUTOFF_TYPE_LABELS[version.cutoffConfig?.gradeType ?? ""] ?? "Por cortes"
          : SINGLE_GRADE_LABEL,
      isCutoffModel: version.model.modelType === "CUTOFFS",
      scaleMin: version.scaleMin,
      scaleMax: version.scaleMax,
      decimals: version.decimals,
      passingGrade: version.passingGrade,
      riskThreshold: version.riskThreshold,
      tracksAttendance: version.tracksAttendance,
      minAttendancePct: version.minAttendancePct,
      tracksFailedSubjects: version.tracksFailedSubjects,
      maxFailedSubjects: version.maxFailedSubjects,
      components: [...version.components].sort((a, b) => a.position - b.position),
    };
  },

  /** Pending (F4): not yet wired to `POST /tracking-records` and its `cutoff-grades` / `metrics`. */
  async create(_payload: FollowUpPayload): Promise<void> {
    throw new Error(FOLLOW_UP_PENDING_MESSAGE);
  },

  /** Pending: not yet wired to the backend's `/tracking-records` endpoints. */
  async saveDraft(_payload: Partial<FollowUpPayload>): Promise<void> {
    throw new Error(FOLLOW_UP_PENDING_MESSAGE);
  },
};
