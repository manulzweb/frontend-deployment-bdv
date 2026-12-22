import type { ReactNode } from "react";
import { formatNumber } from "~/modules/grading/utils/labels";
import { StatusBadge } from "~/shared/components/StatusBadge";
import type { AcademicResult } from "../services/academicResultsService";
import { ACADEMIC_STATUS_BADGES, gradeToShow, pendingCutoffs } from "../utils/resultView";

/** Read-only results of one period. There is no input here: the backend owns every figure. */
export function AcademicResultCard({ result }: { result: AcademicResult }) {
  const grade = gradeToShow(result);
  const pending = pendingCutoffs(result);
  const hint =
    grade.kind === "final" ? "Calculada con todos los cortes del periodo."
      : pending.length > 0 ? `Pendiente por enviar: ${pending.join(", ")}.`
        : "El sistema aún no tiene una nota final para este periodo.";
  return (
    <div className="mt-2 rounded-[14px] border border-line bg-surface-2 p-3.5">
      <dl className="grid gap-x-4 gap-y-3 @min-[440px]:grid-cols-3">
        <Figure label={grade.kind === "final" ? "Nota final" : "Nota estimada"}>
          <span className="tnum text-[22px] leading-tight font-bold">{formatNumber(grade.value)}</span>
          {grade.kind === "estimated" && (
            <span className="rounded-full border border-dashed border-warning px-2 py-0.5 text-xs font-semibold text-warning">
              Estimada
            </span>
          )}
        </Figure>
        <Figure label="Nota normalizada">
          <span className="tnum text-[22px] leading-tight font-bold">{formatNumber(result.normalizedGrade)}</span>
          {result.normalizedGrade !== null && <span className="text-[13px] text-muted">de 100</span>}
        </Figure>
        <Figure label="Estado académico">
          <StatusBadge status={result.academicStatus} options={ACADEMIC_STATUS_BADGES} />
        </Figure>
      </dl>
      <p className="mt-3 text-xs text-muted [overflow-wrap:anywhere]">
        {hint}
        {result.normalizedGrade === null && " La nota normalizada se calcula con la nota final."}
      </p>
    </div>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">{children}</dd>
    </div>
  );
}
