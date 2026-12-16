import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";
import type {
  GradingModelVersion,
  GradingModelVersionFormValues,
  PublishGradingModelPayload,
} from "../types/gradingModel.types";

/**
 * Contract for HU-03, written after the backend rules (bdv-backend AGENTS.md, section 5):
 * a version hangs from its IES, lists answer `{ data, meta }` and publishing is a
 * workflow action (`POST …/:versionId/publish`). The fields follow
 * `grading_model_versions`, `cutoff_configs` and `grading_model_components` in
 * prisma/schema.prisma.
 *
 * The backend (branch fix/ies-tenant-schema-job) has the tables but not these
 * endpoints yet, so they answer 404 until HU-03 lands there.
 */
const base = (iesId: string) => `/ies/${iesId}/grading-model-versions`;

/** The backend validates the payload; here we only need an object with an id. */
const versionSchema = z.looseObject({ id: z.string() });

export const GRADING_MODEL_API_MISSING =
  "El servidor todavía no ofrece el servicio de modelos de calificación (HU-03). Puedes probar el modelo con notas, pero no guardarlo ni publicarlo.";

/** Turns the 404 of a missing endpoint into a message the user understands. */
function explain(error: unknown): never {
  if (error instanceof ApiError && error.status === 404) {
    throw new ApiError(404, GRADING_MODEL_API_MISSING, error.details);
  }
  throw error;
}

export const gradingModelService = {
  async getByInstitution(iesId: string): Promise<GradingModelVersion[]> {
    const items = await fetchAllPages(base(iesId), versionSchema, "los modelos de calificación");
    return items as unknown as GradingModelVersion[];
  },

  createVersion(iesId: string, payload: GradingModelVersionFormValues): Promise<GradingModelVersion> {
    return httpClient.post<GradingModelVersion>(base(iesId), payload).catch(explain);
  },

  updateVersion(
    iesId: string,
    versionId: string,
    payload: GradingModelVersionFormValues,
  ): Promise<GradingModelVersion> {
    return httpClient.patch<GradingModelVersion>(`${base(iesId)}/${versionId}`, payload).catch(explain);
  },

  publishVersion(
    iesId: string,
    versionId: string,
    payload: PublishGradingModelPayload,
  ): Promise<GradingModelVersion> {
    return httpClient
      .post<GradingModelVersion>(`${base(iesId)}/${versionId}/publish`, payload)
      .catch(explain);
  },
};
