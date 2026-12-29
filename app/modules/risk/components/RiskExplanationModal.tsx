import { useEffect, useState } from "react";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { RISK_DOT_CLASSES, RISK_LABELS } from "~/modules/students/constants/risk";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { Skeleton } from "~/shared/ui/primitives";
import { riskService, type ApiRiskLevel, type RiskExplanation } from "../services/riskService";
import {
  DIMENSION_LABELS,
  MODE_LABELS,
  criticalReasonText,
  indicatorLabel,
  indicatorValue,
  toRiskLevel,
} from "../utils/risk";

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; explanation: RiskExplanation | null };

const card = "rounded-xl border border-line bg-surface p-4";

function Level({ level }: { level: ApiRiskLevel }) {
  const value = toRiskLevel(level);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-ink">
      <span aria-hidden className={`size-2 rounded-full ${RISK_DOT_CLASSES[value]}`} />
      {RISK_LABELS[value]}
    </span>
  );
}

const score = (value: number | null) => (value === null ? null : value.toLocaleString("es-CO", { maximumFractionDigits: 1 }));

/** Why the engine gave each level: the indicators, the threshold each one met and the aggregation. */
export function RiskExplanationModal({ isOpen, onClose, studentId, studentName, period }: {
  isOpen: boolean; onClose: () => void; studentId: string; studentName: string; period: AcademicPeriod;
}) {
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    setLoad({ status: "loading" });
    riskService.explanation(studentId, period.id, controller.signal).then(
      (explanation) => { if (!controller.signal.aborted) setLoad({ status: "ready", explanation }); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ status: "error", message: error instanceof Error ? error.message : "No se pudo cargar la explicación." });
      },
    );
    return () => controller.abort();
  }, [isOpen, studentId, period.id]);

  const explanation = load.status === "ready" ? load.explanation : null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cómo se calculó el riesgo" description={`${studentName} · Periodo ${period.code}`} size="3xl">
      <div className="grid gap-3">
        {load.status === "loading" && <div role="status" aria-label="Cargando explicación" className="grid gap-3"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>}
        {load.status === "error" && <p role="alert" className="rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-3 py-2 text-[13px] text-risk-high">{load.message}</p>}
        {load.status === "ready" && !explanation && <p className="text-[14px] text-muted">El motor aún no ha evaluado al estudiante en este periodo.</p>}

        {explanation && (
          <>
            <section className={card} aria-labelledby="risk-overall-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="risk-overall-title" className="font-sans text-[15px] font-bold text-ink">Riesgo general</h3>
                <Level level={explanation.overall.level} />
              </div>
              <p className="mt-1 text-xs text-muted">
                Calculado {formatDateTime(explanation.calculatedAt)}
                {explanation.overall.mode ? ` · ${MODE_LABELS[explanation.overall.mode].label}: ${MODE_LABELS[explanation.overall.mode].hint.toLowerCase()}` : ""}
                {score(explanation.overall.score) ? ` · Puntaje ${score(explanation.overall.score)}` : ""}
              </p>
              {explanation.overall.contributions.length > 0 && (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {explanation.overall.contributions.map((item) => (
                    <li key={item.dimension} className="flex items-center justify-between gap-2 rounded-[10px] bg-surface-2 px-3 py-2 text-[13px]">
                      <span className="text-ink">{DIMENSION_LABELS[item.dimension]}{explanation.overall.mode === "WEIGHTED" ? ` · peso ${item.weight} %` : ""}</span>
                      <Level level={item.level} />
                    </li>
                  ))}
                </ul>
              )}
              {explanation.overall.criticalReasons.length > 0 && (
                <div className="mt-3 rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-3 py-2 text-[13px] text-ink">
                  <p className="font-semibold">Situaciones críticas</p>
                  <ul className="mt-1 list-disc pl-5">
                    {explanation.overall.criticalReasons.map((reason) => <li key={reason}>{criticalReasonText(reason)}</li>)}
                  </ul>
                </div>
              )}
            </section>

            {explanation.dimensions.map((dimension) => (
              <section key={dimension.dimension} className={card} aria-labelledby={`risk-${dimension.dimension}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id={`risk-${dimension.dimension}`} className="font-sans text-[15px] font-bold text-ink">{DIMENSION_LABELS[dimension.dimension]}</h3>
                  {dimension.score !== null && <span className="text-sm text-muted">Puntaje {score(dimension.score)}</span>}
                  <Level level={dimension.level} />
                </div>
                {!dimension.indicators ? (
                  <p className="mt-1 text-[13px] text-muted">El detalle de esta dimensión es información reservada de bienestar.</p>
                ) : dimension.indicators.length === 0 ? (
                  <p className="mt-1 text-[13px] text-muted">Sin datos para evaluar esta dimensión.</p>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-[13px] lg:[&_tr>:first-child]:pl-8">
                      <thead className="text-xs text-muted">
                        <tr>
                          <th scope="col" className="py-1.5 pr-3 font-semibold">Indicador</th>
                          <th scope="col" className="py-1.5 pr-3 font-semibold">Valor</th>
                          <th scope="col" className="py-1.5 pr-3 font-semibold">Umbral cumplido</th>
                          <th scope="col" className="py-1.5 font-semibold">Nivel</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dimension.indicators.map((item) => (
                          <tr key={item.indicator} className="border-t border-line align-top">
                            <th scope="row" className="py-2 pr-3 font-medium text-ink">{indicatorLabel(item.indicator)}</th>
                            <td className="py-2 pr-3 text-ink">{indicatorValue(item.indicator, item.actual)}</td>
                            <td className="py-2 pr-3 text-muted">
                              {item.rule ? `${item.rule.operator} ${indicatorValue(item.indicator, item.rule.value)}` : "Ninguno: dentro de lo esperado"}
                            </td>
                            <td className="py-2"><Level level={item.level} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
            <p className="text-xs text-muted">
              El motor solo usa datos medibles: notas, asistencia, indicadores de bienestar, autorreportes, promoción y plan de condonación. No usa observaciones ni textos libres.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
