export type PeriodStatus = "SCHEDULED" | "OPEN" | "CLOSED";

export interface AcademicPeriod {
  id: string;
  code: string;
  startDate: string;
  endDate: string;
  cutsWindowStart: string;
  cutsWindowEnd: string;
  selfReportWindowStart: string;
  selfReportWindowEnd: string;
  closingDate: string;
  status: PeriodStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface PeriodFormValues {
  code: string;
  startDate: string;
  endDate: string;
  cutsWindowStart: string;
  cutsWindowEnd: string;
  selfReportWindowStart: string;
  selfReportWindowEnd: string;
  closingDate: string;
}

export interface PeriodFilters {
  search?: string;
  status?: PeriodStatus | "";
}

export interface PeriodExtensionPayload {
  institutionId: string;
  newClosingDate: string;
  reason: string;
}

export interface PeriodExtension extends PeriodExtensionPayload {
  id?: string;
  periodId?: string;
  createdAt?: string;
}
