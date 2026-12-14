import { httpClient } from "~/shared/api/httpClient";
import type { Student, StudentListResponse, StudentQuery } from "../types/student.types";

const ENDPOINT = "/beneficiaries";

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
  /** Paginated list; the backend limits an operator to the students of their IES. */
  getAll(query: StudentQuery = {}): Promise<StudentListResponse> {
    return httpClient.get<StudentListResponse>(`${ENDPOINT}${toQueryString(query)}`);
  },

  getById(id: string): Promise<Student> {
    return httpClient.get<Student>(`${ENDPOINT}/${encodeURIComponent(id)}`);
  },
};
