import { httpClient } from "~/shared/api/httpClient";
import type {
  GradingModelVersion,
  GradingModelVersionFormValues,
  PublishGradingModelPayload,
} from "../types/gradingModel.types";

export const gradingModelService = {
  getByInstitution(institutionId: string): Promise<GradingModelVersion[]> {
    return httpClient.get<GradingModelVersion[]>(
      `/institutions/${institutionId}/grading-models`,
    );
  },

  createVersion(
    institutionId: string,
    payload: GradingModelVersionFormValues,
  ): Promise<GradingModelVersion> {
    return httpClient.post<GradingModelVersion>(
      `/institutions/${institutionId}/grading-models`,
      payload,
    );
  },

  updateVersion(
    institutionId: string,
    versionId: string,
    payload: GradingModelVersionFormValues,
  ): Promise<GradingModelVersion> {
    return httpClient.patch<GradingModelVersion>(
      `/institutions/${institutionId}/grading-models/versions/${versionId}`,
      payload,
    );
  },

  publishVersion(
    institutionId: string,
    versionId: string,
    payload: PublishGradingModelPayload,
  ): Promise<GradingModelVersion> {
    return httpClient.post<GradingModelVersion>(
      `/institutions/${institutionId}/grading-models/versions/${versionId}/publish`,
      payload,
    );
  },
};
