import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import type { Student, StudentListResponse, StudentQuery, StudentStatusPayload, StudentUpdatePayload } from "../types/student.types";

const ENDPOINT = "/beneficiaries";

/** Beneficiario tal como lo devuelve el backend (`beneficiaryResponseSchema`). */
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
  status: z.enum(["ACTIVE", "DEFERRED", "SUSPENDED", "BENEFIT_LOST", "WITHDRAWN", "GRADUATED", "CONDONED"]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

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

  /** Every beneficiary matching the filters, in any status: `GET /beneficiaries` is paginated. */
  listAll(query: Pick<StudentQuery, "iesId" | "programId">, signal?: AbortSignal): Promise<Student[]> {
    return fetchAllPages(ENDPOINT, studentSchema, "beneficiarios", { iesId: query.iesId, programId: query.programId }, signal);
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
