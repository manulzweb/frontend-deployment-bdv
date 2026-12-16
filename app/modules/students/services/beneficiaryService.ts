import { programService } from "~/modules/programs/services/programService";
import { httpClient } from "~/shared/api/httpClient";
import type { Student } from "../types/student.types";

export type Registration = Pick<Student, "fullName" | "documentNumber" | "email" | "phone" | "originSchool" | "iesId" | "programId" | "currentSemester" | "admissionDate" | "cohortYear">;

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
  /** Program catalog for the selectors; the `Program` type lives in the programs module. */
  programs: (signal: AbortSignal) => programService.listAll({}, signal),
};
