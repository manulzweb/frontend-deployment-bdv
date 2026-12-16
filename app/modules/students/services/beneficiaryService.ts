import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { MAX_PAGE_LIMIT, parsePage } from "~/shared/api/pagination";
import type { Student } from "../types/student.types";

export type Registration = Pick<Student, "fullName" | "documentNumber" | "email" | "phone" | "originSchool" | "iesId" | "programId" | "currentSemester" | "admissionDate" | "cohortYear">;

const programSchema = z.object({
  id: z.string().min(1),
  iesId: z.string(),
  name: z.string(),
  active: z.boolean(),
  durationSemesters: z.number().int(),
});

export type Program = z.infer<typeof programSchema>;

export interface ImportValidation {
  totalRows: number;
  validRows: number;
  rejectedRows: number;
  rejected: { row: number; errors: { field: string | null; message: string }[] }[];
}

interface ImportReport extends ImportValidation {
  importedRows: number;
}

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
  async programs(signal: AbortSignal) {
    const programs: Program[] = [];
    for (let page = 1; ; page++) {
      const body = await httpClient.get<unknown>(`/programs?limit=${MAX_PAGE_LIMIT}&page=${page}`, { signal });
      const { data, meta } = parsePage(programSchema, body, "programas");
      programs.push(...data);
      if (!meta.hasNext) return programs;
    }
  },
};
