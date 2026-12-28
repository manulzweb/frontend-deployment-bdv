import { STATUS_CAUSES, STUDENT_STATUSES } from "../constants/status";
import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import type { Student, StudentListResponse, StudentQuery, StudentStatusPayload, StudentUpdatePayload } from "../types/student.types";

const ENDPOINT = "/beneficiaries";

const LEGACY_STATUSES = ["DEFERRED", "BENEFIT_LOST", "CONDONED"] as const;
const API_STATUSES = [...STUDENT_STATUSES, ...LEGACY_STATUSES] as const;

type ApiStatus = (typeof API_STATUSES)[number];
type NormalizedStatus = {
  status: Student["status"];
  statusCause: Student["statusCause"];
};

function normalizeStatus(status: ApiStatus, cause?: Student["statusCause"]): NormalizedStatus {
  switch (status) {
    case "DEFERRED":
      return { status: "SUSPENDED", statusCause: cause ?? "DEFERRAL" };
    case "BENEFIT_LOST":
      return { status: "WITHDRAWN", statusCause: cause ?? "BENEFIT_LOSS" };
    case "CONDONED":
      return { status: "GRADUATED", statusCause: cause ?? "CONDONATION" };
    case "SUSPENDED":
      return { status: "SUSPENDED", statusCause: cause === undefined ? "SUSPENSION" : cause };
    case "WITHDRAWN":
      return { status: "WITHDRAWN", statusCause: cause === undefined ? "WITHDRAWAL" : cause };
    case "GRADUATED":
      return { status: "GRADUATED", statusCause: cause === undefined ? "GRADUATION" : cause };
    default:
      return { status: "ACTIVE", statusCause: cause ?? null };
  }
}

/**
 * Beneficiario tal como lo devuelve el backend.
 * Acepta tanto el contrato nuevo (`status` de 4 valores + `statusCause`) como
 * el contrato anterior (`DEFERRED`, `BENEFIT_LOST`, `CONDONED` sin `statusCause`).
 */
const studentSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  documentNumber: z.string(),
  email: z.string(),
  phone: z.string(),
  sex: z.enum(["FEMALE", "MALE", "OTHER", "NOT_REPORTED"]).optional(),
  originSchool: z.string(),
  iesId: z.string(),
  programId: z.string(),
  currentSemester: z.number().int(),
  admissionDate: z.string(),
  cohortYear: z.number().int(),
  status: z.enum(API_STATUSES),
  statusCause: z.enum(STATUS_CAUSES).nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}).transform(({ status, statusCause, ...rest }) => ({
  ...rest,
  ...normalizeStatus(status, statusCause),
}));

function toQueryString(query: StudentQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "") continue;
    params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const studentService = {
  /**
   * Una página de beneficiarios; el backend limita al operador a los de su IES.
   * El backend responde `{ data, meta }`; las páginas usan `pagination`.
   */
  async getAll(query: StudentQuery = {}, signal?: AbortSignal): Promise<StudentListResponse> {
    const body = await httpClient.get<unknown>(`${ENDPOINT}${toQueryString(query)}`, { signal });
    const { data, meta } = parsePage(studentSchema, body, "beneficiarios");
    const students: Student[] = data;
    return {
      data: students,
      pagination: { page: meta.page, limit: meta.limit, total: meta.total, totalPages: meta.totalPages },
    };
  },

  /** Every beneficiary matching the filters, in any status unless one is given: `GET /beneficiaries` is paginated. */
  listAll(query: Pick<StudentQuery, "iesId" | "programId" | "status" | "search" | "cohortYear" | "sortBy" | "direction">, signal?: AbortSignal): Promise<Student[]> {
    const { iesId, programId, status, search, cohortYear, sortBy, direction } = query;
    return fetchAllPages(ENDPOINT, studentSchema, "beneficiarios", {
      iesId, programId, status, search, cohortYear: cohortYear === undefined ? undefined : String(cohortYear), sortBy, direction,
    }, signal);
  },

  getById(id: string, signal?: AbortSignal): Promise<Student> {
    return httpClient.get<Student>(`${ENDPOINT}/${encodeURIComponent(id)}`, { signal });
  },

  update(id: string, data: StudentUpdatePayload): Promise<Student> {
    return httpClient.patch<Student>(`${ENDPOINT}/${encodeURIComponent(id)}`, data);
  },

  updateStatus(id: string, data: StudentStatusPayload): Promise<Student> {
    return httpClient.patch<Student>(
      `${ENDPOINT}/${encodeURIComponent(id)}/status`,
      data,
    );
  },
};
