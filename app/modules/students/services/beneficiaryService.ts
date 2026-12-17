import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { MAX_PAGE_LIMIT, parsePage } from "~/shared/api/pagination";
import type { Student } from "../types/student.types";

/** Body of `POST /beneficiaries`. */
export type Registration = Pick<Student, "fullName" | "documentNumber" | "email" | "phone" | "originSchool" | "iesId" | "programId" | "currentSemester" | "admissionDate" | "cohortYear"> & { sex: NonNullable<Student["sex"]> };

const programSchema = z.object({
  id: z.string().min(1),
  iesId: z.string(),
  name: z.string(),
  active: z.boolean(),
  durationSemesters: z.number().int(),
});

export type Program = z.infer<typeof programSchema>;

export type ImportRejectionReason = "INVALID_ROW" | "DUPLICATE_IN_FILE" | "ALREADY_REGISTERED" | "EMAIL_IN_USE" | "NOT_FOUND";

export interface ImportRejectedRow {
  row: number;
  reason?: ImportRejectionReason;
  errors: { field: string | null; message: string }[];
}

/** Response of `POST /beneficiaries/import/validate`: nothing is stored. */
export interface ImportValidation {
  totalRows: number;
  validRows: number;
  rejectedRows: number;
  rejected: ImportRejectedRow[];
}

/** Response of `POST /beneficiaries/import`: `importedRows` are the rows actually saved. */
export interface ImportReport extends ImportValidation {
  importedRows: number;
  imported: { row: number; id: string }[];
}

/** The workbook travels as `multipart/form-data` with a single `file` part. */
function workbookData(file: File) {
  const data = new FormData();
  data.append("file", file);
  return data;
}

export const beneficiaryService = {
  create: (data: Registration) => httpClient.post<Student>("/beneficiaries", data),
  validateWorkbook: (file: File) =>
    httpClient.post<ImportValidation>("/beneficiaries/import/validate", workbookData(file)),
  importWorkbook: (file: File) =>
    httpClient.post<ImportReport>("/beneficiaries/import", workbookData(file)),
  /** Every page of `GET /programs`, optionally narrowed to one IES (`?iesId=`). */
  async programs(signal?: AbortSignal, iesId?: string) {
    const programs: Program[] = [];
    const scope = iesId ? `&iesId=${encodeURIComponent(iesId)}` : "";
    for (let page = 1; ; page++) {
      const body = await httpClient.get<unknown>(`/programs?limit=${MAX_PAGE_LIMIT}&page=${page}${scope}`, { signal });
      const { data, meta } = parsePage(programSchema, body, "programas");
      programs.push(...data);
      if (!meta.hasNext) return programs;
    }
  },
};
