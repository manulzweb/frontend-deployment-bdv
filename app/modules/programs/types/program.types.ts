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

export interface ProgramFilters {
  iesId?: string;
  search?: string;
  schedule?: ProgramSchedule;
  active?: boolean;
  page?: number;
  limit?: number;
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
  schedule: ProgramSchedule;
  reason: string;
}
