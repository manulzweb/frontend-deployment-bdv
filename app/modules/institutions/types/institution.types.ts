/** Matches the backend IES contract (`/ies`, HU-01). */
export type InstitutionStatus = "DRAFT" | "ACTIVE" | "INACTIVE";

/**
 * Grading templates M1–M4. Not part of the IES in the backend: grading models
 * are their own resource (HU-03), so this value is not sent yet.
 */
export type GradingModelType =
  | "WEIGHTED_CUTS"      // M1: weighted cuts
  | "ACCUMULATED_CUTS"   // M2: accumulated cuts
  | "PROGRESS_PERCENTAGE" // M3: progress percentage
  | "SINGLE_FINAL_GRADE"; // M4: single final grade

export interface ContactInfo {
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  website?: string;
}

export interface Institution {
  id: string;
  name: string;
  taxId: string;
  contactInfo: ContactInfo;
  status: InstitutionStatus;
  createdAt: string;
  updatedAt: string;
}

/** Body of `POST /ies`. */
export interface InstitutionPayload {
  name: string;
  taxId: string;
  contactInfo: ContactInfo | null;
}

/** Body of `PATCH /ies/:id`. */
export interface InstitutionUpdatePayload extends Partial<InstitutionPayload> {
  status?: InstitutionStatus;
  reason?: string | null;
}

export interface InstitutionFormValues {
  name: string;
  taxId: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  reason: string;
  status: InstitutionStatus;
}

export interface InstitutionFilters {
  search?: string;
  status?: InstitutionStatus | "";
}
