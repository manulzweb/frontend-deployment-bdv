import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { StatusDot } from "~/shared/ui/primitives";
import type { ModelType, VersionContent } from "../types/grading.types";
import {
  AVERAGE_TYPE_LABEL, DIMENSION_LABEL, ENGLISH_MODE_LABEL, GRADE_TYPE_LABEL, MISSING_POLICY_LABEL,
  MODEL_TYPE_LABEL, PERIODICITY_LABEL, RISK_LEVEL_LABEL, RISK_LEVEL_TONE, SINGLE_MODE_LABEL,
  describeRule, formatNumber,
} from "../utils/labels";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="list-row flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <span className="text-[15px] text-muted">{label}</span>
      <span className="min-w-0 text-left text-[15px] font-medium text-ink sm:text-right">{children}</span>
    </div>
  );
}

type EditTarget = "parameters" | "grades" | "tracking" | "rules";
const segmentColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-7)",
];

/** Read-only configuration of a version (published versions are immutable). */
export function VersionDetails({ content, modelType, review = false, onEdit }: {
  onEdit?: (target: EditTarget) => void; review?: boolean; content: VersionContent; modelType: ModelType;
}) {
  const heading = (title: string, step: EditTarget) => (
    <div className="flex items-baseline justify-between gap-2">
      <h3 className="section-label">{title}</h3>
      {onEdit && <button type="button" className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-secondary hover:underline"
        aria-label={`Editar ${title}`} onClick={() => onEdit(step)}>
        <Pencil size={14} aria-hidden />Editar
      </button>}
    </div>
  );
  const weighted = content.components.some((component) => component.weightPct !== null);
  const total = content.components.reduce((sum, item) => sum + (item.weightPct ?? 0), 0);
  const calc = modelType === "CUTOFFS" && content.cutoffConfig
    ? GRADE_TYPE_LABEL[content.cutoffConfig.gradeType]
    : content.singleGradeConfig
      ? content.singleGradeConfig.mode === "AVERAGE" && content.singleGradeConfig.averageType
        ? AVERAGE_TYPE_LABEL[content.singleGradeConfig.averageType]
        : SINGLE_MODE_LABEL[content.singleGradeConfig.mode]
      : "—";

  return (
    <div className={review ? "model-review" : "grid gap-6"}>
      <div>
        {heading("Parámetros académicos", "parameters")}
        <div className="list-group">
          <Row label="Tipo">{MODEL_TYPE_LABEL[modelType]}</Row>
          <Row label="Escala"><span className="tnum">{formatNumber(content.scaleMin)} a {formatNumber(content.scaleMax)}</span></Row>
          <Row label="Decimales"><span className="tnum">{content.decimals}</span></Row>
          <Row label="Nota aprobatoria"><span className="tnum">{formatNumber(content.passingGrade)}</span></Row>
          <Row label="Riesgo académico"><span className="tnum">Por debajo de {formatNumber(content.passingGrade)}</span></Row>
          <Row label="Periodicidad">{PERIODICITY_LABEL[content.periodicity]}</Row>
        </div>
      </div>

      <div>
        {heading((modelType === "CUTOFFS" ? "Cortes" : "Notas") + " · " + calc, "grades")}
        <div className="list-group">
          {content.components.map((component, index) => (
            <div key={`${component.name}-${index}`} className="list-row flex-wrap justify-between">
              <span className="min-w-0 text-[15px] text-ink">
                {component.name}
                {!component.required && <span className="ml-2 text-[13px] text-muted">Opcional</span>}
              </span>
              {weighted && <span className="tnum text-[15px] font-semibold text-ink">{formatNumber(component.weightPct)} %</span>}
            </div>
          ))}
          {review && weighted && (
            <div className="flex flex-wrap items-center gap-3 py-3 text-sm font-semibold">
              <div className="tnum flex h-6 min-w-24 flex-1 overflow-hidden rounded-md text-xs text-on-primary" aria-hidden>
                {content.components.map(({ weightPct }, index) => weightPct !== null && weightPct > 0 && (
                  <span key={index} className="@container grid min-w-0 place-items-center border-surface not-last:border-r"
                    style={{ flex: `${weightPct} 1 0%`, background: segmentColors[index % segmentColors.length] }}>
                    <span className={`hidden whitespace-nowrap ${Number.isInteger(weightPct) ? "@min-[3rem]:block" : "@min-[4.25rem]:block"}`}>
                      {formatNumber(weightPct)} %
                    </span>
                  </span>
                ))}
              </div>
              <span className={Math.abs(total - 100) < 0.001 ? "text-secondary" : "text-danger"}>Total {formatNumber(total)} %</span>
            </div>
          )}
          {modelType === "CUTOFFS" && content.cutoffConfig && (
            <>
              <Row label="Cortes sin nota">{MISSING_POLICY_LABEL[content.cutoffConfig.missingCutoffPolicy]}</Row>
              {content.cutoffConfig.gradeType === "PROGRESS" && (
                <Row label="Proyección">{content.cutoffConfig.projectProgress ? "Proyecta la nota sobre el total" : "Solo informa el avance"}</Row>
              )}
            </>
          )}
        </div>
      </div>

      <div>
        {heading("Seguimiento", "tracking")}
        <div className="list-group">
          <Row label="Asistencia">
            {content.tracksAttendance
              ? content.minAttendancePct === null ? "Se registra" : <span className="tnum">Mínimo {formatNumber(content.minAttendancePct)} %</span>
              : "No se registra"}
          </Row>
          <Row label="Inglés">
            {ENGLISH_MODE_LABEL[content.englishMode]}
            {content.englishPassingGrade !== null && <span className="tnum"> · aprueba con {formatNumber(content.englishPassingGrade)}</span>}
          </Row>
          <Row label="Méritos académicos">{content.tracksMerits ? "Se registran" : "No se registran"}</Row>
          <Row label="Asignaturas perdidas">
            {content.tracksFailedSubjects
              ? content.maxFailedSubjects === null ? "Se registran" : <span className="tnum">Máximo {content.maxFailedSubjects}</span>
              : "No se registran"}
          </Row>
        </div>
      </div>

      <div>
        {heading("Reglas de promoción", "rules")}
        {content.promotionRules.length ? (
          <div className="list-group">
            {content.promotionRules.map((rule, index) => (
              <div key={index} className="list-row flex-wrap justify-between">
                <span className="min-w-0 text-[15px] text-ink">{describeRule(rule.indicator, rule.operator, rule.value)}</span>
                <span className="shrink-0 text-[13px] text-muted">{rule.blocking ? "Bloqueante" : "Informativa"}</span>
              </div>
            ))}
          </div>
        ) : <p className="px-1 text-[15px] text-muted">Sin reglas de promoción.</p>}
      </div>

      <div>
        {heading("Reglas de riesgo de esta versión académica", "rules")}
        {content.riskRules.length ? (
          <div className="list-group">
            {content.riskRules.map((rule, index) => (
              <div key={index} className="list-row flex-wrap justify-between">
                <span className="min-w-0 text-[15px] text-ink">
                  <span className="text-muted">{DIMENSION_LABEL[rule.dimension]} · </span>
                  {describeRule(rule.indicator, rule.operator, rule.value)}
                  {rule.weight !== null && <span className="tnum text-muted"> · peso {formatNumber(rule.weight)} %</span>}
                </span>
                <StatusDot tone={RISK_LEVEL_TONE[rule.level]}>{RISK_LEVEL_LABEL[rule.level]}</StatusDot>
              </div>
            ))}
          </div>
        ) : <p className="px-1 text-[15px] text-muted">Sin reglas de riesgo.</p>}
      </div>
    </div>
  );
}
