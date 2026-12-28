import { afterEach, expect, it, vi } from "vitest";
import { planEvidenceService } from "../services/planEvidenceService";
import { planService, type CondonationPlanDetail } from "../services/planService";
import { CorrectionNotSentError, FileNotUploadedError, sendCorrection, sendStudentPlan, studentPlanSchema, type StudentPlanValues } from "./StudentPlanModal";

const plan = {
  id: "plan-1", beneficiaryId: "b-1", periodId: "p-1",
  progress: { completedHours: 0, totalIntensityHours: 24, completionPercentage: 0 },
} as CondonationPlanDetail;
const file = new File(["x"], "soporte.pdf", { type: "application/pdf" });
const values = (changes: Partial<StudentPlanValues>): StudentPlanValues => ({
  withActivity: true, planActivityId: "a-1", executedOn: "2026-12-01", hours: "4,5", description: " Taller ", file: null, ...changes,
});
const valid = (changes: Partial<StudentPlanValues>) => studentPlanSchema(plan).isValid(values(changes));

afterEach(() => { vi.restoreAllMocks(); });

it("exige el archivo solo cuando no se registra una actividad", async () => {
  expect(await valid({})).toBe(true);
  expect(await valid({ withActivity: false, hours: "", planActivityId: "" })).toBe(false);
  expect(await valid({ withActivity: false, hours: "", planActivityId: "", file })).toBe(true);
  expect(await valid({ hours: "" })).toBe(false);
  expect(await valid({ file: new File(["x"], "datos.xlsx") })).toBe(false);
});

it("registra la actividad y sube el archivo con el mismo texto", async () => {
  const record = vi.spyOn(planService, "recordExecution").mockResolvedValue({} as never);
  const upload = vi.spyOn(planEvidenceService, "upload").mockResolvedValue();
  await sendStudentPlan(plan, values({ file }));
  expect(record).toHaveBeenCalledWith("plan-1", { planActivityId: "a-1", executedOn: "2026-12-01", hours: 4.5, description: "Taller" });
  expect(upload).toHaveBeenCalledWith(plan, file, "Taller");
});

it("avisa que las horas quedaron guardadas si solo falla el archivo", async () => {
  vi.spyOn(planService, "recordExecution").mockResolvedValue({} as never);
  vi.spyOn(planEvidenceService, "upload").mockRejectedValue(new Error("Sin conexión."));
  await expect(sendStudentPlan(plan, values({ file }))).rejects.toBeInstanceOf(FileNotUploadedError);
  await expect(sendStudentPlan(plan, values({ file, withActivity: false }))).rejects.toThrow("Sin conexión.");
});

it("no sube el archivo si la actividad no se pudo registrar", async () => {
  vi.spyOn(planService, "recordExecution").mockRejectedValue(new Error("409"));
  const upload = vi.spyOn(planEvidenceService, "upload").mockResolvedValue();
  await expect(sendStudentPlan(plan, values({ file }))).rejects.toThrow("409");
  expect(upload).not.toHaveBeenCalled();
});

it("en un plan devuelto exige la respuesta y deja el archivo opcional", async () => {
  const schema = studentPlanSchema({ ...plan, status: "RETURNED" });
  const answer = values({ withActivity: false, hours: "", planActivityId: "" });
  expect(await schema.isValid(answer)).toBe(true);
  expect(await schema.isValid({ ...answer, description: "  " })).toBe(false);
});

it("sube el archivo corregido y después responde al operador", async () => {
  const upload = vi.spyOn(planEvidenceService, "upload").mockResolvedValue();
  const answer = vi.spyOn(planService, "submitCorrection").mockResolvedValue({} as never);
  await sendCorrection(plan, values({ file }));
  expect(upload).toHaveBeenCalledBefore(answer);

  answer.mockRejectedValue(new Error("Sin conexión."));
  await expect(sendCorrection(plan, values({ file }))).rejects.toBeInstanceOf(CorrectionNotSentError);
  await expect(sendCorrection(plan, values({}))).rejects.toThrow("Sin conexión.");
});
