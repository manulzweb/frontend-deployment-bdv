import type { ReactNode } from "react";
import { StatusDot } from "~/shared/ui/primitives";
import type { ModelType, VersionContent } from "../types/grading.types";
import {
  AVERAGE_TYPE_LABEL, DIMENSION_LABEL, ENGLISH_MODE_LABEL, GRADE_TYPE_LABEL, MISSING_POLICY_LABEL,
  MODEL_TYPE_LABEL, PERIODICITY_LABEL, RISK_LEVEL_LABEL, RISK_LEVEL_TONE, SINGLE_MODE_LABEL,
  describeRule, formatNumber,
} from "../utils/labels";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="list-row justify-between">
      <span className="text-[15px] text-muted">{label}</span>
      <span className="min-w-0 text-right text-[15px] font-medium text-ink">{children}</span>
    </div>
  );
}

/** Read-only configuration of a version (published versions are immutable). */
export function VersionDetails({ content, modelType }: { content: VersionContent; modelType: ModelType }) {
  const weighted = content.components.some((component) => component.weightPct !== null);
  const calc = modelType === "CUTOFFS" && content.cutoffConfig
    ? GRADE_TYPE_LABEL[content.cutoffConfig.gradeType]
    : content.singleGradeConfig
      ? content.singleGradeConfig.mode === "AVERAGE" && content.singleGradeConfig.averageType
        ? AVERAGE_TYPE_LABEL[content.singleGradeConfig.averageType]
        : SINGLE_MODE_LABEL[content.singleGradeConfig.mode]
      : "—";

  return (
    <div className="grid gap-6">
      <div>
        <h3 className="section-label">Parámetros académicos</h3>
        <div className="list-group">
          <Row label="Tipo">{MODEL_TYPE_LABEL[modelType]}</Row>
          <Row label="Escala"><span className="tnum">{formatNumber(content.scaleMin)} a {formatNumber(content.scaleMax)}</span></Row>
          <Row label="Decimales"><span className="tnum">{content.decimals}</span></Row>
          <Row label="Nota aprobatoria"><span className="tnum">{formatNumber(content.passingGrade)}</span></Row>
          <Row label="Umbral de riesgo"><span className="tnum">{content.riskThreshold === null ? "Sin umbral" : formatNumber(content.riskThreshold)}</span></Row>
          <Row label="Periodicidad">{PERIODICITY_LABEL[content.periodicity]}</Row>
        </div>
      </div>

      <div>
        <h3 className="section-label">{modelType === "CUTOFFS" ? "Cortes" : "Notas"} · {calc}</h3>
        <div className="list-group">
          {content.components.map((component, index) => (
            <div key={`${component.name}-${index}`} className="list-row justify-between">
              <span className="min-w-0 text-[15px] text-ink">
                {component.name}
                {!component.required && <span className="ml-2 text-[13px] text-muted">Opcional</span>}
              </span>
              {weighted && <span className="tnum text-[15px] font-semibold text-ink">{formatNumber(component.weightPct)} %</span>}
            </div>
          ))}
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
        <h3 className="section-label">Seguimiento</h3>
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
        <h3 className="section-label">Reglas de promoción</h3>
        {content.promotionRules.length ? (
          <div className="list-group">
            {content.promotionRules.map((rule, index) => (
              <div key={index} className="list-row justify-between">
                <span className="min-w-0 text-[15px] text-ink">{describeRule(rule.indicator, rule.operator, rule.value)}</span>
                <span className="shrink-0 text-[13px] text-muted">{rule.blocking ? "Bloqueante" : "Informativa"}</span>
              </div>
            ))}
          </div>
        ) : <p className="px-1 text-[15px] text-muted">Sin reglas de promoción.</p>}
      </div>

      <div>
        <h3 className="section-label">Reglas de riesgo</h3>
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
