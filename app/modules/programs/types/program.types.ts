/** Matches the backend academic program contract (`/programs`, HU-02). */
export type ProgramSchedule = "DAY" | "NIGHT" | "MIXED" | "VIRTUAL";

export interface Program {
  id: string;
  iesId: string;
  ies: { id: string; name: string };
  name: string;
  durationSemesters: number;
  schedule: ProgramSchedule;
  active: boolean;
  beneficiaryCount: number;
  createdAt: string;
  updatedAt: string;
}

/** `meta` of every paginated list of the backend. */
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ProgramPage {
  data: Program[];
  meta: PageMeta;
}

/** Response of `GET /program-stats`. */
export interface ProgramStats {
  total: number;
  active: number;
  inactive: number;
  linkedBeneficiaries: number;
}

/** Query params of `GET /programs`. */
export interface ProgramFilters {
  iesId?: string;
  search?: string;
  schedule?: ProgramSchedule;
  active?: boolean;
  page?: number;
  limit?: number;
}

/** Values of the filters card; empty strings mean "all". */
export interface ProgramFilterValues {
  search: string;
  schedule: ProgramSchedule | "";
  status: "" | "ACTIVE" | "INACTIVE";
}

/** Body of `POST /programs`. */
export interface CreateProgramPayload {
  iesId: string;
  name: string;
  durationSemesters: number;
  schedule: ProgramSchedule;
}

/** Body of `PATCH /programs/:id`. The IES cannot change. */
export interface UpdateProgramPayload {
  name?: string;
  durationSemesters?: number;
  schedule?: ProgramSchedule;
  reason?: string | null;
}

/** Body of `PATCH /programs/:id/status`. */
export interface UpdateProgramStatusPayload {
  active: boolean;
  reason?: string | null;
}

export interface ProgramFormValues {
  name: string;
  durationSemesters: string;
  schedule: ProgramSchedule | "";
  reason: string;
}

export interface ProgramStatusFormValues {
  reason: string;
}
