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
  /**
   * Not in the backend contract yet: the risk engine (F11) has no endpoint.
   * Until it arrives every level shows as "Sin información" (F3 step 6).
   */
  risk?: StudentRiskProfile;
  /**
   * Not in the backend contract yet: follow-ups (F4) have no endpoint.
   * ISO date-time of the latest follow-up; absent shows "Sin registro".
   */
  lastFollowUpAt?: string | null;
}

/** Body of `PATCH /beneficiaries/:id`. */
export type StudentUpdatePayload = Partial<
  Pick<Student, "fullName" | "email" | "phone" | "originSchool" | "admissionDate">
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
export interface StudentQuery {
  search?: string;
  iesId?: string;
  programId?: string;
  status?: StudentStatus;
  cohortYear?: number;
  page?: number;
  limit?: number;
}

/** Values of the filter form; empty strings mean "no filter". */
export interface StudentFilterValues {
  search: string;
  iesId: string;
  status: StudentStatus | "";
  cohortYear: string;
}
