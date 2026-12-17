/**
 * Types of the students module. The backend calls a student a "beneficiary"
 * (`/beneficiaries`); field names follow its response contract.
 */

/** Statuses of section 5.1 of the functional design. */
export type StudentStatus =
  | "ACTIVE"
  | "DEFERRED"
  | "SUSPENDED"
  | "BENEFIT_LOST"
  | "WITHDRAWN"
  | "GRADUATED"
  | "CONDONED";

export type BeneficiarySex = "FEMALE" | "MALE" | "OTHER" | "NOT_REPORTED";

/** Traffic-light levels of section 8.2; `none` = "Sin información". */
export type RiskLevel = "minimal" | "low" | "moderate" | "high" | "none";

export interface StudentRiskProfile {
  overall: RiskLevel;
  academic: RiskLevel;
  wellbeing: RiskLevel;
  lifeProject: RiskLevel;
  forgiveness: RiskLevel;
}

export interface Student {
  id: string;
  fullName: string;
  documentNumber: string;
  email: string;
  phone: string;
  sex?: BeneficiarySex;
  originSchool: string;
  iesId: string;
  programId: string;
  currentSemester: number;
  /** Calendar day, `YYYY-MM-DD`. */
  admissionDate: string;
  cohortYear: number;
  status: StudentStatus;
  createdAt: string;
  updatedAt: string;
  risk?: StudentRiskProfile;

}

/** Body of `PATCH /beneficiaries/:id` (only the fields that changed). */
export type StudentUpdatePayload = Partial<
  Pick<Student, "fullName" | "email" | "phone" | "sex" | "originSchool" | "admissionDate">
>;

/** Body of `PATCH /beneficiaries/:id/status`. */
export interface StudentStatusPayload {
  status: StudentStatus;
  reason: string;
  effectiveDate: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface StudentListResponse {
  data: Student[];
  pagination: Pagination;
}

/** Query parameters of `GET /beneficiaries`. */
export const SORT_FIELDS = { institution: "Institución", program: "Programa", semester: "Semestre", cohortYear: "Convocatoria" } as const;
export type SortField = keyof typeof SORT_FIELDS;

export interface StudentQuery {
  inactiveOnly?: "true";
  sortBy?: SortField;
  direction?: "asc" | "desc";
  search?: string;
  iesId?: string;
  programId?: string;
  status?: StudentStatus;
  cohortYear?: number;
  sex?: BeneficiarySex;
  page?: number;
  limit?: number;
}

/** Directory filters as they live in the URL; empty strings mean "no filter". */
export interface StudentDirectoryFilters {
  iesId: string;
  programId: string;
  status: StudentStatus | "";
  cohortYear: string;
}
