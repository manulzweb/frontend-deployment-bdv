import type { ClosureDetail, ClosureRow } from "../services/closureService";

/** Complete record, open and ready to request its closure. */
export const closureDetail = (changes: Partial<ClosureDetail> = {}): ClosureDetail => ({
  id: "tr-1", iesId: "ies-1", beneficiaryId: "ben-1", periodId: "per-1", semester: 3,
  estimatedGrade: 4.05, finalGrade: 4.05, normalizedGrade: 81, academicStatus: "PASSED",
  observations: null, returnComment: null, status: "OPEN", closedAt: null, updatedAt: "2026-12-21T15:00:00.000Z",
  cutoffGrades: [
    { componentId: "c1", grade: 4, notGraded: false, status: "SUBMITTED" },
    { componentId: "c2", grade: 4.1, notGraded: false, status: "SUBMITTED" },
  ],
  englishRecord: null,
  gradingModel: {
    name: "Modelo por cortes", version: 1, englishMode: "NOT_APPLICABLE",
    components: [{ id: "c2", position: 2, name: "Corte 2" }, { id: "c1", position: 1, name: "Corte 1" }],
  },
  ...changes,
});

export const closureRow = (changes: Partial<ClosureRow> = {}): ClosureRow => {
  const { gradingModel, ...record } = closureDetail();
  return {
    ...record, components: gradingModel.components, beneficiaryName: "Estudiante Simulado", documentNumber: "SIM-1",
    periodCode: "2026-2", programName: "Programa Simulado", ...changes,
  };
};
