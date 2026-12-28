/**
 * Types of the students module. The backend calls a student a "beneficiary"
 * (`/beneficiaries`); field names follow its response contract.
 */

import type { PlanStatus } from "~/modules/condonation-plans/services/planService";
import type { AcademicStatus } from "~/modules/follow-ups/services/trackingRecordService";
import type { ApiRiskLevel } from "~/modules/risk/services/riskService";
import type { STATUS_CAUSES, STUDENT_STATUSES } from "../constants/status";

export type StudentStatus = typeof STUDENT_STATUSES[number];
export type StatusCause = typeof STATUS_CAUSES[number];
export type StatusChange =
  | { status: "ACTIVE"; cause?: never }
  | { status: "SUSPENDED"; cause: "SUSPENSION" | "DEFERRAL" }
  | { status: "WITHDRAWN"; cause: "WITHDRAWAL" | "BENEFIT_LOSS" }
  | { status: "GRADUATED"; cause: "GRADUATION" };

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
  statusCause: StatusCause | null;
  createdAt: string;
  updatedAt: string;
  risk?: StudentRiskProfile;

}

/** Body of `PATCH /beneficiaries/:id` (only the fields that changed). */
export type StudentUpdatePayload = Partial<
  Pick<Student, "fullName" | "email" | "phone" | "sex" | "originSchool" | "admissionDate">
>;

/** Body of `PATCH /beneficiaries/:id/status`. */
export type StudentStatusPayload = StatusChange & {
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
  /** Overall risk in the current period; only in the follow-up view. */
  riskLevel: ApiRiskLevel | "";
  /** Academic status in the current period, or `NONE` without a tracking record; only in the follow-up view. */
  academicStatus: AcademicStatus | "NONE" | "";
  /** Condonation plan of the current period, or `NONE` without a plan; only in the follow-up view. */
  planStatus: PlanStatus | "NONE" | "";
}
