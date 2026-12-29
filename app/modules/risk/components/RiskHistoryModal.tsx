import { useEffect, useId, useMemo, useState } from "react";
import { History } from "lucide-react";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { Pager } from "~/modules/periods/components/PeriodData";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { RISK_LABELS } from "~/modules/students/constants/risk";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { loadPeriods } from "~/shell/data";
import {
  RISK_DIMENSIONS,
  riskService,
  type ApiRiskLevel,
  type RiskAssessment,
  type RiskDimension,
} from "../services/riskService";
import { DIMENSION_LABELS, TREND_LABELS, indicatorLabel } from "../utils/risk";

interface RiskHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
}

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

const API_RISK_BADGES: StatusBadgeMap<ApiRiskLevel> = {
  MINIMAL: { label: RISK_LABELS.minimal, variant: "success" },
  LOW: { label: RISK_LABELS.low, variant: "neutral" },
  MODERATE: { label: RISK_LABELS.moderate, variant: "warning" },
  HIGH: { label: RISK_LABELS.high, variant: "danger" },
  NO_DATA: { label: RISK_LABELS.none, variant: "neutral" },
};

const FILTER_DIMENSIONS: readonly RiskDimension[] = ["OVERALL", ...RISK_DIMENSIONS];

function summarizeFactor(item: RiskAssessment): string {
  const parts: string[] = [];
  if (item.trend) parts.push(`Tendencia: ${TREND_LABELS[item.trend]}`);

  const rules = item.appliedRules;
  if (Array.isArray(rules) && rules.length > 0) {
    const first = rules[0] as Record<string, unknown> | undefined;
    if (first && typeof first.indicator === "string") {
      const op = typeof first.operator === "string" ? first.operator : "";
      const val = typeof first.value === "number" || typeof first.value === "string" ? String(first.value) : "";
      parts.push(`${indicatorLabel(first.indicator)} ${op} ${val}`.trim());
    } else {
      parts.push(`${rules.length} ${rules.length === 1 ? "regla aplicada" : "reglas aplicadas"}`);
    }
  } else if (rules && typeof rules === "object") {
    const obj = rules as Record<string, unknown>;
    if (Array.isArray(obj.matched) && obj.matched.length > 0) {
      const first = obj.matched[0] as Record<string, unknown> | undefined;
      if (first && typeof first.indicator === "string") {
        parts.push(`Factor: ${indicatorLabel(first.indicator)}`);
      }
    } else if (Array.isArray(obj.criticalReasons) && obj.criticalReasons.length > 0) {
      parts.push("Con situación crítica registrada");
    }
  }

  return parts.length > 0 ? parts.join(" · ") : "Evaluación automática";
}

export function RiskHistoryModal({
  isOpen,
  onClose,
  studentId,
  studentName,
}: RiskHistoryModalProps) {
  const usuario = useUsuario();
  const canRead = tienePermiso(usuario, "reportes:ver");
  const periodSelectId = useId();
  const dimensionSelectId = useId();

  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [periodId, setPeriodId] = useState("");
  const [dimension, setDimension] = useState<RiskDimension | "">("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<RiskAssessment[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setPage(1);
    let active = true;
    loadPeriods().then(
      (loaded) => {
        if (!active) return;
        setPeriods([...loaded].sort((a, b) => b.startDate.localeCompare(a.startDate)));
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !canRead) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    riskService
      .history(
        studentId,
        {
          page,
          limit: 10,
          periodId: periodId || undefined,
          dimension: dimension || undefined,
        },
        controller.signal,
      )
      .then(
        (result) => {
          if (controller.signal.aborted) return;
          setItems(result.data);
          setMeta(result.meta);
          setLoading(false);
        },
        (cause: unknown) => {
          if (controller.signal.aborted) return;
          setError(errorText(cause, "No se pudo consultar el historial de riesgo."));
          setLoading(false);
        },
      );
    return () => controller.abort();
  }, [isOpen, canRead, studentId, page, periodId, dimension, attempt]);

  const periodCodeOf = useMemo(() => {
    const map = new Map(periods.map((period) => [period.id, period.code]));
    return (id: string) => map.get(id) ?? "—";
  }, [periods]);

  const formatScore = (score: number | null) =>
    score === null ? "—" : score.toLocaleString("es-CO", { maximumFractionDigits: 1 });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      fixedHeader
      fixedHeight
      title="Historial de evaluaciones de riesgo"
      description={studentName}
      footer={
        <div className="flex w-full justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      {!canRead ? (
        <EmptyState
          title="Sin acceso al historial"
          description="Tu rol no tiene permiso para consultar evaluaciones de riesgo."
        />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-3 rounded-[16px] border border-line bg-surface-2 p-3.5 sm:grid-cols-2">
            <div className="grid gap-1">
              <label htmlFor={periodSelectId} className="field-label mb-0">
                Periodo académico
              </label>
              <select
                id={periodSelectId}
                className="input"
                value={periodId}
                onChange={(event) => {
                  setPeriodId(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todos los periodos</option>
                {periods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <label htmlFor={dimensionSelectId} className="field-label mb-0">
                Dimensión
              </label>
              <select
                id={dimensionSelectId}
                className="input"
                value={dimension}
                onChange={(event) => {
                  setDimension(event.target.value as RiskDimension | "");
                  setPage(1);
                }}
              >
                <option value="">Todas las dimensiones</option>
                {FILTER_DIMENSIONS.map((dim) => (
                  <option key={dim} value={dim}>
                    {DIMENSION_LABELS[dim]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error ? (
            <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
          ) : loading ? (
            <div role="status" aria-label="Cargando historial de riesgo" className="grid gap-2">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-16 w-full rounded-[14px]" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-[16px] border border-line bg-surface-2">
              <EmptyState
                icon={<History size={22} aria-hidden />}
                title="No hay evaluaciones registradas"
                description={
                  periodId || dimension
                    ? "No se encontraron evaluaciones de riesgo con los filtros seleccionados."
                    : "El motor aún no ha registrado evaluaciones de riesgo para este estudiante."
                }
                action={
                  (periodId || dimension) && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setPeriodId("");
                        setDimension("");
                        setPage(1);
                      }}
                    >
                      Limpiar filtros
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <div className="grid gap-3">
              <ul className="grid gap-2.5 md:hidden">
                {items.map((item) => (
                    <li
                      key={item.id}
                      className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">
                            {DIMENSION_LABELS[item.dimension]}
                          </p>
                          <p className="tnum text-xs text-muted">
                            {periodCodeOf(item.periodId)} · {formatDateTime(item.calculatedAt)}
                          </p>
                        </div>
                        <StatusBadge status={item.level} options={API_RISK_BADGES} />
                      </div>
                      <p className="tnum text-xs text-muted">
                        Puntaje: <strong className="text-ink">{formatScore(item.score)}</strong> ·{" "}
                        {summarizeFactor(item)}
                      </p>
                    </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto rounded-[16px] border border-line bg-surface md:block">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <caption className="sr-only">Historial de evaluaciones de riesgo</caption>
                  <thead className="bg-surface-2 text-xs text-muted">
                    <tr className="border-b border-line">
                      <th scope="col" className="px-3.5 py-3 font-semibold">Fecha</th>
                      <th scope="col" className="px-3.5 py-3 font-semibold">Periodo</th>
                      <th scope="col" className="px-3.5 py-3 font-semibold">Dimensión</th>
                      <th scope="col" className="px-3.5 py-3 font-semibold">Nivel</th>
                      <th scope="col" className="px-3.5 py-3 font-semibold">Puntaje</th>
                      <th scope="col" className="px-3.5 py-3 font-semibold">Resumen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {items.map((item) => (
                      <tr key={item.id} className="align-top hover:bg-surface-2">
                        <td className="tnum px-3.5 py-3 text-xs text-muted whitespace-nowrap">
                          {formatDateTime(item.calculatedAt)}
                        </td>
                        <td className="tnum px-3.5 py-3 font-medium text-ink whitespace-nowrap">
                          {periodCodeOf(item.periodId)}
                        </td>
                        <td className="px-3.5 py-3 font-medium text-ink">
                          {DIMENSION_LABELS[item.dimension]}
                        </td>
                        <td className="px-3.5 py-3">
                          <StatusBadge status={item.level} options={API_RISK_BADGES} />
                        </td>
                        <td className="tnum px-3.5 py-3 font-semibold text-ink">
                          {formatScore(item.score)}
                        </td>
                        <td className="px-3.5 py-3 text-xs text-muted [overflow-wrap:anywhere]">
                          {summarizeFactor(item)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {meta && <Pager meta={meta} onChange={setPage} />}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
