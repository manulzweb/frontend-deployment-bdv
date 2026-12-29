import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** A record as `GET /api/v1/tracking-records/:id` returns it. */
export const recordBody = (overrides: Record<string, unknown> = {}) => ({
  id: "rec-1", iesId: "ies-1", beneficiaryId: "ben-1", periodId: "per-1", programId: "prog-1", semester: 3, versionId: "ver-1",
  estimatedGrade: 3.8, finalGrade: null, normalizedGrade: null, academicStatus: "IN_PROGRESS",
  attendancePct: null, failedSubjects: null, merits: null, observations: null, recommendations: null, returnComment: null,
  status: "OPEN", closedAt: null, createdAt: "2026-08-01T13:00:00.000Z", updatedAt: "2026-08-01T13:00:00.000Z",
  gradingModel: {
    modelId: "m-1", code: "M1", name: "Ponderado", modelType: "CUTOFFS", versionId: "ver-1", version: 2,
    scaleMin: 0, scaleMax: 5, decimals: 1, passingGrade: 3, riskThreshold: 3.5, periodicity: "SEMIANNUAL",
    tracksAttendance: true, minAttendancePct: 80, englishMode: "NOT_APPLICABLE", englishPassingGrade: null,
    tracksMerits: false, tracksFailedSubjects: true, maxFailedSubjects: 1,
    cutoffConfig: { gradeType: "WEIGHTED", projectProgress: null, missingCutoffPolicy: "EXCLUDE" }, singleGradeConfig: null,
    components: [
      { id: "c-1", position: 1, name: "First cutoff", weightPct: 30, required: true },
      { id: "c-2", position: 2, name: "Second cutoff", weightPct: 70, required: true },
    ],
  },
  cutoffGrades: [{
    id: "g-1", trackingRecordId: "rec-1", componentId: "c-1", grade: 3.8, cumulativeGrade: null, progressPct: null,
    gradedOn: "2026-08-20", notGraded: false, notGradedReason: null, notes: null, status: "SUBMITTED", correctionReason: null,
    registeredById: "u-1", submittedAt: "2026-08-20T13:00:00.000Z", createdAt: "2026-08-20T13:00:00.000Z", updatedAt: "2026-08-20T13:00:00.000Z",
  }],
  englishRecord: null,
  ...overrides,
});

function backend(responses: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ method: string; url: string; body?: unknown }> = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "c" });
    calls.push({ method: init?.method ?? "GET", url: url.replace(API, ""), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const next = responses.shift()!;
    return json(next.status ?? 200, next.body);
  }) as typeof fetch;
  return calls;
}

async function loadService() {
  vi.resetModules();
  return (await import("./trackingRecordService")).trackingRecordService;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("trackingRecordService", () => {
  it("reads the record of a beneficiary in a period", async () => {
    const calls = backend([{ body: recordBody() }]);
    const record = await (await loadService()).findForBeneficiary("ben-1", "per-1");
    expect(record?.gradingModel.components).toHaveLength(2);
    expect(record?.cutoffGrades[0].status).toBe("SUBMITTED");
    expect(calls[0]).toMatchObject({ method: "GET", url: "/beneficiaries/ben-1/tracking-records/per-1" });
  });

  it("returns null when the record was not opened yet (404)", async () => {
    backend([{ status: 404, body: { statusCode: 404, message: "Tracking record for beneficiary \"ben-1\" in period \"per-1\" does not exist." } }]);
    expect(await (await loadService()).findForBeneficiary("ben-1", "per-1")).toBeNull();
  });

  it("opens a record with the beneficiary and the period", async () => {
    const calls = backend([{ status: 201, body: recordBody() }]);
    await (await loadService()).open("ben-1", "per-1");
    expect(calls[0]).toMatchObject({ method: "POST", url: "/tracking-records", body: { beneficiaryId: "ben-1", periodId: "per-1" } });
  });

  it("saves a cutoff and returns the recalculated record with its warnings", async () => {
    const calls = backend([{ body: {
      trackingRecord: recordBody({ estimatedGrade: 3.2 }),
      warnings: [{ code: "SHARP_GRADE_DROP", message: "Grade dropped", previousGrade: 4.5, currentGrade: 3.2, drop: 1.3 }],
    } }]);
    const result = await (await loadService()).saveCutoff("rec-1", { componentId: "c-2", grade: 3.2, submit: false });
    expect(result.record.estimatedGrade).toBe(3.2);
    expect(result.warnings[0].code).toBe("SHARP_GRADE_DROP");
    expect(calls[0]).toMatchObject({ method: "POST", url: "/tracking-records/rec-1/cutoff-grades", body: { componentId: "c-2", grade: 3.2, submit: false } });
  });

  it("corrects a submitted cutoff with its reason", async () => {
    const calls = backend([{ body: { trackingRecord: recordBody(), warnings: [] } }]);
    await (await loadService()).correctCutoff("rec-1", "g-1", { grade: 4, correctionReason: "Error de digitación" });
    expect(calls[0]).toMatchObject({ method: "PATCH", url: "/tracking-records/rec-1/cutoff-grades/g-1", body: { grade: 4, correctionReason: "Error de digitación" } });
  });

  it("returns a record for correction with the reason", async () => {
    const calls = backend([{ body: recordBody({ status: "CORRECTION_PENDING", returnComment: "Falta el corte 2" }) }]);
    const record = await (await loadService()).returnForCorrection("rec-1", "Falta el corte 2");
    expect(record.status).toBe("CORRECTION_PENDING");
    expect(calls[0]).toMatchObject({ method: "POST", url: "/tracking-records/rec-1/return-for-correction", body: { reason: "Falta el corte 2" } });
  });

  it("lists rows with the filters it was given", async () => {
    const row = { ...recordBody(), beneficiaryName: "Ana Pérez", documentNumber: "100", periodCode: "2026-2", programName: "Medicina", components: recordBody().gradingModel.components };
    const calls = backend([{ body: { data: [row], meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false } } }]);
    const { data } = await (await loadService()).page({ page: 1, limit: 20, periodId: "per-1", status: "CLOSURE_REQUESTED", search: " " });
    expect(data[0].beneficiaryName).toBe("Ana Pérez");
    expect(calls[0].url).toBe("/tracking-records?page=1&limit=20&periodId=per-1&status=CLOSURE_REQUESTED");
  });

  it("rejects a response without the expected shape", async () => {
    backend([{ body: { id: "rec-1" } }]);
    await expect((await loadService()).getById("rec-1")).rejects.toThrow("no tiene el formato esperado");
  });

  it("reads wellbeing indicators with numeric and level values", async () => {
    const indicator = (id: string, scale: string | null, value: unknown) => ({
      id, iesId: "ies-1", trackingRecordId: "rec-1", cycle: 1, beneficiaryId: "ben-1", periodId: "per-1",
      dimension: "WELLBEING", indicator: "PHYSICAL_HEALTH", scale, value, notes: null, registeredById: null, updatedById: null,
      createdAt: "2026-08-01T13:00:00.000Z", updatedAt: "2026-08-01T13:00:00.000Z",
    });
    backend([{ body: { data: [indicator("w-1", "LEVEL", "HIGH"), indicator("w-2", "NUMERIC", 4), indicator("w-3", null, "Bueno")], meta: { page: 1, limit: 100, total: 3, totalPages: 1, hasNext: false, hasPrev: false } } }]);
    const list = await (await loadService()).listIndicators("rec-1");
    expect(list.map((item) => item.value)).toEqual(["HIGH", 4, "Bueno"]);
  });

  it("lists beneficiary wellbeing history with period, dimension, indicator and date range filters", async () => {
    const row = {
      id: "w-10", iesId: "ies-1", trackingRecordId: "rec-1", cycle: 2, beneficiaryId: "ben-1", periodId: "per-2",
      dimension: "WELLBEING", indicator: "EMOTIONAL_SOCIAL", scale: "NUMERIC", value: 3,
      notes: "Seguimiento en curso", registeredById: "u-1", updatedById: null,
      createdAt: "2026-10-15T14:00:00.000Z", updatedAt: "2026-10-15T14:00:00.000Z",
    };
    const calls = backend([{
      body: { data: [row], meta: { page: 1, limit: 10, total: 1, totalPages: 1, hasNext: false, hasPrev: false } },
    }]);

    const result = await (await loadService()).listBeneficiaryWellbeingHistory("ben-1", {
      page: 1,
      limit: 10,
      periodId: "per-2",
      dimension: "WELLBEING",
      indicator: "EMOTIONAL_SOCIAL",
      from: "2026-10-01",
      to: "2026-10-31",
    });

    expect(calls[0].url).toBe(
      "/beneficiaries/ben-1/wellbeing-indicators?page=1&limit=10&periodId=per-2&dimension=WELLBEING&indicator=EMOTIONAL_SOCIAL&from=2026-10-01&to=2026-10-31",
    );
    expect(result.data[0]).toMatchObject({ id: "w-10", periodId: "per-2", value: 3, notes: "Seguimiento en curso" });
  });

  it("reads chronological cutoff grade history with previous and new values", async () => {
    const calls = backend([{
      body: {
        cutoffId: "g-1",
        entries: [
          {
            id: "aud-1",
            action: "CREATE",
            changedById: "u-1",
            changedByName: "Operador IES",
            changedAt: "2026-08-20T13:00:00.000Z",
            reason: null,
            previousValue: null,
            newValue: {
              grade: 3.5, cumulativeGrade: null, progressPct: null, gradedOn: "2026-08-20",
              notGraded: false, notGradedReason: null, notes: null, status: "SUBMITTED", correctionReason: null,
            },
          },
          {
            id: "aud-2",
            action: "UPDATE",
            changedById: "u-1",
            changedByName: "Operador IES",
            changedAt: "2026-08-25T16:15:00.000Z",
            reason: "Recalificación de laboratorio",
            previousValue: {
              grade: 3.5, cumulativeGrade: null, progressPct: null, gradedOn: "2026-08-20",
              notGraded: false, notGradedReason: null, notes: null, status: "SUBMITTED", correctionReason: null,
            },
            newValue: {
              grade: 4.2, cumulativeGrade: null, progressPct: null, gradedOn: "2026-08-20",
              notGraded: false, notGradedReason: null, notes: null, status: "SUBMITTED", correctionReason: "Recalificación de laboratorio",
            },
          },
        ],
      },
    }]);

    const history = await (await loadService()).getCutoffGradeHistory("rec-1", "g-1");
    expect(calls[0].url).toBe("/tracking-records/rec-1/cutoff-grades/g-1/history");
    expect(history.cutoffId).toBe("g-1");
    expect(history.entries).toHaveLength(2);
    expect(history.entries[1]).toMatchObject({
      action: "UPDATE",
      reason: "Recalificación de laboratorio",
      previousValue: { grade: 3.5 },
      newValue: { grade: 4.2 },
    });
  });
});
