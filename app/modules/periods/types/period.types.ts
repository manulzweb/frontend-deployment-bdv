/** Matches the backend academic period contract (`/academic-periods`, HU-05). */
export type PeriodStatus = "SCHEDULED" | "OPEN" | "CLOSED";

/** A date window as the backend returns it (ISO datetimes). */
export interface DateWindow {
  name?: string;
  /** Order of the grade cut-off the window belongs to (cut-off windows only). */
  modelId?: string;
  iesId?: string;
  cutoffOrder?: number;
  startDate: string;
  endDate: string;
}

export interface AcademicPeriod {
  id: string;
  code: string;
  startDate: string;
  endDate: string;
  gradeDeadline: string;
  gradeCutoffWindows: DateWindow[];
  selfReportWindows: DateWindow[];
  status: PeriodStatus;
  createdAt: string;
  updatedAt: string;
}

/** A window in the form; dates are `YYYY-MM-DD`. */
export interface DateWindowFormValues {
  modelId?: string;
  iesId?: string;
  cutoffOrder?: number;
  original?: DateWindow;
  name: string;
  startDate: string;
  endDate: string;
}

export interface PeriodFormValues {
  reason: string;
  code: string;
  startDate: string;
  endDate: string;
  gradeDeadline: string;
  gradeCutoffWindows?: DateWindowFormValues[];
  selfReportWindows: DateWindowFormValues[];
}

/** Body of `POST /academic-periods` and `PATCH /academic-periods/:id`. */
export interface PeriodPayload {
  code: string;
  startDate: string;
  endDate: string;
  gradeDeadline: string;
  gradeCutoffWindows?: DateWindow[];
  selfReportWindows: DateWindow[];
}

export interface PeriodFilters {
  search?: string;
  status?: PeriodStatus | "";
}

export interface ExtendDeadlineFormValues {
  iesId: string;
  newDeadline: string;
  reason: string;
}

export interface ExtendDeadlinePayload {
  newDeadline: string;
  reason: string;
}

/** Settings of one IES inside a period (response of extend-deadline and per-IES close). */
export interface PeriodIesConfig {
  id: string;
  periodId: string;
  iesId: string;
  extendedDeadline: string | null;
  extensionReason: string | null;
  closed: boolean;
  closedAt: string | null;
  closingReason: string | null;
  closureRequestedAt: string | null;
  closureRequestedById: string | null;
  closureRequestReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PeriodIesFilters {
  pendingClosure?: boolean;
  page?: number;
  limit?: number;
}

/** Body of `POST /academic-periods/:id/reopen`. */
export interface ReopenPeriodPayload {
  reason: string;
  gradeDeadline: string;
  endDate?: string;
}

export interface ReopenPeriodFormValues {
  reason: string;
  gradeDeadline: string;
  endDate: string;
}
