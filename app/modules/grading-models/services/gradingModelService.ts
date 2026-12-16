import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";
import type {
  CreateAssignmentPayload,
  CreateGradingModelPayload,
  GradingModel,
  GradingModelAssignment,
  GradingModelVersion,
  VersionContent,
} from "../types/gradingModel.types";

/**
 * HU-03 endpoints of bdv-backend `develop` (src/modules/grading-models):
 * the catalog of models is global, a version is edited while it is a DRAFT and
 * frozen once published, and an IES uses a published version from a period on.
 */

const versionSummarySchema = z.looseObject({
  id: z.string(),
  version: z.number(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
});
const modelSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  modelType: z.enum(["CUTOFFS", "SINGLE_GRADE"]),
  versions: z.array(versionSummarySchema),
});
const assignmentSchema = z.looseObject({
  id: z.string(),
  versionId: z.string(),
  fromPeriodId: z.string(),
  toPeriodId: z.string().nullable(),
});

export const gradingModelService = {
  /** Whole catalog, every page. */
  async listModels(): Promise<GradingModel[]> {
    return (await fetchAllPages("/grading-models", modelSchema, "los modelos de calificación")) as unknown as GradingModel[];
  },

  /** Creates the model with its version 1 as a DRAFT (`versions[0]`). */
  createModel(payload: CreateGradingModelPayload): Promise<GradingModel> {
    return httpClient.post<GradingModel>("/grading-models", payload);
  },

  getVersion(versionId: string): Promise<GradingModelVersion> {
    return httpClient.get<GradingModelVersion>(`/grading-model-versions/${versionId}`);
  },

  /** Replaces the whole content of a DRAFT version. */
  updateDraft(versionId: string, content: VersionContent): Promise<GradingModelVersion> {
    return httpClient.patch<GradingModelVersion>(`/grading-model-versions/${versionId}`, content);
  },

  /** Checks the blocking rules and freezes the version. */
  publish(versionId: string): Promise<GradingModelVersion> {
    return httpClient.post<GradingModelVersion>(`/grading-model-versions/${versionId}/publish`);
  },

  /** Assignments of the IES, newest first. */
  async listAssignments(iesId: string): Promise<GradingModelAssignment[]> {
    return (await fetchAllPages(
      `/ies/${iesId}/grading-model-assignments`,
      assignmentSchema,
      "las asignaciones del modelo de calificación",
    )) as unknown as GradingModelAssignment[];
  },

  /** Puts a published version in force for the IES; the first one activates the IES. */
  assign(iesId: string, payload: CreateAssignmentPayload): Promise<GradingModelAssignment> {
    return httpClient.post<GradingModelAssignment>(`/ies/${iesId}/grading-model-assignments`, payload);
  },
};
