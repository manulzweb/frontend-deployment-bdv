import { httpClient } from "~/shared/api/httpClient";
import type { Student } from "../types/student.types";

export type Registration = Pick<Student, "fullName" | "documentNumber" | "email" | "phone" | "originSchool" | "iesId" | "programId" | "currentSemester" | "admissionDate" | "cohortYear">;

export interface Program {
  id: string;
  iesId: string;
  name: string;
  active: boolean;
  durationSemesters: number;
}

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
      const response = await httpClient.get<{ data: Program[]; meta: { hasNext: boolean } }>(
        "/programs?limit=100&page=" + page, { signal },
      );
      programs.push(...response.data);
      if (!response.meta.hasNext) return programs;
    }
  },
};
