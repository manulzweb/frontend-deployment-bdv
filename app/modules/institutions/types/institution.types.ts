export type InstitutionStatus = "DRAFT" | "ACTIVE";

export type GradingModelType =
  | "WEIGHTED_CUTS"      // M1: Cortes ponderados
  | "ACCUMULATED_CUTS"   // M2: Cortes acumulados
  | "PROGRESS_PERCENTAGE" // M3: Porcentaje de avance
  | "SINGLE_FINAL_GRADE"; // M4: Nota final única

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