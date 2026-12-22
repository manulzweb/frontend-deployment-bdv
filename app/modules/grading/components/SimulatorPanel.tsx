import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FlaskConical, RotateCcw } from "lucide-react";
import { StatusDot } from "~/shared/ui/primitives";
import { duration, easeOut } from "~/shared/motion";
import type { ModelType, VersionContent } from "../types/grading.types";
import { emptySimulationInput, simulate, type SimulationInput, type SimulationStatus } from "../utils/simulator";
import { DIMENSION_LABEL, RISK_LEVEL_LABEL, RISK_LEVEL_TONE, describeRule, formatGrade, formatNumber } from "../utils/labels";
import { Field, NumberInput } from "./fields";

const STATUS_TEXT: Record<SimulationStatus, { label: string; tone: "success" | "danger" | "warning" | "info" }> = {
  APPROVED: { label: "Aprobado", tone: "success" },
  FAILED: { label: "Reprobado", tone: "danger" },
  AT_RISK: { label: "En riesgo", tone: "warning" },
  ON_TRACK: { label: "En la nota aprobatoria o por encima", tone: "info" },
};

const PROMOTION_TEXT = {
  MEETS: { label: "Cumple", tone: "success" },
  FAILS: { label: "No cumple", tone: "danger" },
  DECISION: { label: "Requiere decisión", tone: "warning" },
} as const;

/**
 * Local grade simulator. Values typed here are only for testing the model and are never sent
 * to the server; the result is always labeled as an estimate.
 */
export function SimulatorPanel({ content, modelType }: { content: VersionContent; modelType: ModelType }) {
  const count = content.components.length;
  const [input, setInput] = useState<SimulationInput>(() => emptySimulationInput(count));
  // Keep the arrays as long as the component list if it changed in a previous step.
  const safeInput = input.grades.length === count ? input : { ...input, ...emptySimulationInput(count), attendancePct: input.attendancePct, failedSubjects: input.failedSubjects, englishGrade: input.englishGrade };
  const result = useMemo(() => simulate(content, modelType, safeInput), [content, modelType, safeInput]);
  const progressMode = modelType === "CUTOFFS" && content.cutoffConfig?.gradeType === "PROGRESS";
  const cumulative = modelType === "CUTOFFS" && content.cutoffConfig?.gradeType !== "WEIGHTED";
  const scaleHint = `De ${formatNumber(content.scaleMin)} a ${formatNumber(content.scaleMax)}`;

  const setList = (list: "grades" | "progress", index: number, value: string) =>
    setInput((current) => {
      const base = current.grades.length === count ? current : { ...current, ...emptySimulationInput(count) };
      const next = [...base[list]];
      next[index] = value;
      return { ...base, [list]: next };
    });

  return (
    <div className="grid gap-6">
      <div role="note" className="flex items-start gap-3 rounded-[18px] bg-warning-soft px-4 py-3 text-[15px] text-ink">
        <FlaskConical size={20} aria-hidden className="mt-0.5 shrink-0 text-warning" />
        <p><strong>Resultado estimado, no oficial.</strong> Los valores que escribas aquí solo sirven para probar el modelo; no se guardan ni cambian notas de ningún estudiante.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid gap-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[17px] font-bold text-ink">Datos de prueba</h3>
            <button type="button" className="btn btn-ghost px-3" onClick={() => setInput(emptySimulationInput(count))}>
              <RotateCcw size={16} aria-hidden />Limpiar
            </button>
          </div>
          <div className="list-group">
            {content.components.map((component, index) => (
              <div key={`${component.name}-${index}`} className={`grid min-w-0 gap-3 px-4 py-3 ${progressMode ? "grid-cols-1 sm:grid-cols-2 sm:items-end" : ""}`}>
                {progressMode && (
                  <Field label={`${component.name} · % de avance`} error={result.inputErrors[`progress.${index}`]}>
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} suffix="%" value={safeInput.progress[index] ?? ""} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => setList("progress", index, event.target.value)} />
                    )}
                  </Field>
                )}
                <Field
                  label={progressMode ? "Nota acumulada" : `${component.name}${cumulative ? " · nota acumulada" : ""}${component.weightPct !== null ? ` · ${formatNumber(component.weightPct)} %` : ""}`}
                  hint={progressMode ? undefined : scaleHint}
                  error={result.inputErrors[`grade.${index}`]}>
                  {({ id, describedBy, invalid }) => (
                    <NumberInput id={id} value={safeInput.grades[index] ?? ""} invalid={invalid} aria-describedby={describedBy}
                      placeholder="Sin nota" onChange={(event) => setList("grades", index, event.target.value)} />
                  )}
                </Field>
              </div>
            ))}
          </div>

          {(content.tracksAttendance || content.tracksFailedSubjects || content.englishMode !== "NOT_APPLICABLE") && (
            <div className="grid gap-4 sm:grid-cols-2">
              {content.tracksAttendance && (
                <Field label="Asistencia" error={result.inputErrors.attendancePct}
                  hint={content.minAttendancePct !== null ? `Mínimo ${formatNumber(content.minAttendancePct)} %` : undefined}>
                  {({ id, describedBy, invalid }) => (
                    <NumberInput id={id} suffix="%" value={safeInput.attendancePct} invalid={invalid} aria-describedby={describedBy}
                      onChange={(event) => setInput((current) => ({ ...current, attendancePct: event.target.value }))} />
                  )}
                </Field>
              )}
              {content.tracksFailedSubjects && (
                <Field label="Asignaturas perdidas" error={result.inputErrors.failedSubjects}
                  hint={content.maxFailedSubjects !== null ? `Máximo ${content.maxFailedSubjects}` : undefined}>
                  {({ id, describedBy, invalid }) => (
                    <NumberInput id={id} inputMode="numeric" value={safeInput.failedSubjects} invalid={invalid} aria-describedby={describedBy}
                      onChange={(event) => setInput((current) => ({ ...current, failedSubjects: event.target.value }))} />
                  )}
                </Field>
              )}
              {content.englishMode !== "NOT_APPLICABLE" && (
                <Field label="Nota de inglés" error={result.inputErrors.englishGrade}
                  hint={content.englishPassingGrade !== null ? `Aprueba con ${formatNumber(content.englishPassingGrade)}` : scaleHint}>
                  {({ id, describedBy, invalid }) => (
                    <NumberInput id={id} value={safeInput.englishGrade} invalid={invalid} aria-describedby={describedBy}
                      onChange={(event) => setInput((current) => ({ ...current, englishGrade: event.target.value }))} />
                  )}
                </Field>
              )}
            </div>
          )}
        </div>

        <section aria-live="polite" aria-label="Resultado del simulador" className="grid gap-4 rounded-[22px] border border-line bg-surface-2 p-5 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
          <p className="text-[13px] font-semibold tracking-[.02em] text-muted uppercase">
            {result.kind === "final" ? "Nota final estimada" : result.kind === "estimate" ? "Nota estimada con datos parciales" : "Sin datos"}
          </p>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p key={`${result.grade}-${result.kind}`}
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: duration.standard, ease: easeOut }}
              className="tnum text-[44px] leading-none font-bold tracking-tight text-ink">
              {result.grade === null ? "—" : formatGrade(result.grade, content.decimals)}
            </motion.p>
          </AnimatePresence>
          {result.normalized !== null && (
            <p className="tnum text-[15px] text-muted">Normalizada: {formatNumber(result.normalized)} / 100</p>
          )}
          {result.status && <StatusDot tone={STATUS_TEXT[result.status].tone}>{STATUS_TEXT[result.status].label}</StatusDot>}
          {result.kind === "empty" && <p className="text-[15px] text-muted">Escribe al menos una nota para ver el resultado.</p>}

          {(result.attendanceBelowMin !== null || result.englishPassed !== null) && (
            <ul className="grid gap-1 text-[15px]">
              {result.attendanceBelowMin !== null && (
                <li><StatusDot tone={result.attendanceBelowMin ? "warning" : "success"}>{result.attendanceBelowMin ? "Asistencia por debajo del mínimo" : "Asistencia suficiente"}</StatusDot></li>
              )}
              {result.englishPassed !== null && (
                <li><StatusDot tone={result.englishPassed ? "success" : "warning"}>{result.englishPassed ? "Inglés aprobado" : "Inglés no aprobado"}</StatusDot></li>
              )}
            </ul>
          )}

          {content.promotionRules.length > 0 && (
            <div className="grid gap-2 border-t border-line pt-4">
              <p className="text-[15px] font-semibold text-ink">
                Promoción: {result.promotionOutcome
                  ? <span className={result.promotionOutcome === "MEETS" ? "text-secondary" : result.promotionOutcome === "FAILS" ? "text-danger" : "text-warning"}>{PROMOTION_TEXT[result.promotionOutcome].label}</span>
                  : <span className="font-normal text-muted">se evalúa con la nota final</span>}
              </p>
              <ul className="grid gap-1 text-[14px] text-muted">
                {result.promotion.map(({ index, result: outcome }) => {
                  const rule = content.promotionRules[index];
                  return (
                    <li key={index}>
                      {outcome === "PASS" ? "✓" : outcome === "FAIL" ? "✕" : "·"} {describeRule(rule.indicator, rule.operator, rule.value)}
                      {outcome === "UNKNOWN" && " (sin dato en el simulador)"}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {result.risk.length > 0 && (
            <div className="grid gap-2 border-t border-line pt-4">
              <p className="text-[15px] font-semibold text-ink">Riesgo por dimensión</p>
              <ul className="grid gap-1.5">
                {result.risk.map((entry) => (
                  <li key={entry.dimension} className="flex flex-wrap items-center justify-between gap-3 text-[15px]">
                    <span className="text-muted">{DIMENSION_LABEL[entry.dimension]}</span>
                    {entry.level
                      ? <StatusDot tone={RISK_LEVEL_TONE[entry.level]}>{RISK_LEVEL_LABEL[entry.level]}</StatusDot>
                      : <span className="text-[14px] text-muted">{entry.evaluable ? "Ninguna regla se activa" : "Sin datos en el simulador"}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-1 border-t border-line pt-4 text-[13px] text-muted">
            <p>{result.formula}</p>
            {result.notes.map((note) => <p key={note}>{note}</p>)}
          </div>
        </section>
      </div>
    </div>
  );
}
