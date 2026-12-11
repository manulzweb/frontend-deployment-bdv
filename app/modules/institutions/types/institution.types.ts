export type InstitutionStatus = "DRAFT" | "ACTIVE";

export type GradingModelType =
  | "WEIGHTED_CUTS"      // M1: weighted cuts
  | "ACCUMULATED_CUTS"   // M2: accumulated cuts
  | "PROGRESS_PERCENTAGE" // M3: progress percentage
  | "SINGLE_FINAL_GRADE"; // M4: single final grade

export interface Institution {
  id: string;
  name: string;
  nit: string;
  contact: string;
  gradingModelType: GradingModelType;
  status: InstitutionStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface InstitutionFormValues {
  name: string;
  nit: string;
  contact: string;
  gradingModelType: GradingModelType | "";
}

export interface InstitutionFilters {
  search?: string;
  status?: InstitutionStatus | "";
}