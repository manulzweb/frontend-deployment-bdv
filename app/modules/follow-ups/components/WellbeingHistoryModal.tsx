import { useEffect, useId, useMemo, useState } from "react";
import { HeartPulse } from "lucide-react";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { Pager } from "~/modules/periods/components/PeriodData";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { Button, EmptyState, ErrorState, Skeleton, StatusDot } from "~/shared/ui/primitives";
import { loadPeriods } from "~/shell/data";
import { DIMENSION_LABELS, INDICATORS } from "../constants/tracking";
import {
  trackingRecordService,
  type WellbeingDimension,
  type WellbeingIndicator,
  type WellbeingIndicatorKey,
} from "../services/trackingRecordService";
import { indicatorValueLabel } from "../utils/tracking";

interface WellbeingHistoryModalProps {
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

const INDICATOR_TITLES = new Map<string, string>(
  INDICATORS.map((item) => [item.key, item.title]),
);

function indicatorTitleOf(key: string): string {
  return INDICATOR_TITLES.get(key) ?? key;
}

function valueTone(indicator: WellbeingIndicator): "success" | "warning" | "neutral" {
  if (indicator.scale === "LEVEL") {
    if (indicator.value === "HIGH") return "success";
    if (indicator.value === "LOW") return "warning";
  }
  if (indicator.scale === "NUMERIC" && typeof indicator.value === "number") {
    if (indicator.value >= 4) return "success";
    if (indicator.value <= 2) return "warning";
  }
  return "neutral";
}

export function WellbeingHistoryModal({
  isOpen,
  onClose,
  studentId,
  studentName,
}: WellbeingHistoryModalProps) {
  const usuario = useUsuario();
  // Critical permission gate: backend WELLBEING_VIEW rejects SUPERVISOR and STUDENT with 403.
  const canView = tienePermiso(usuario, "bienestar:ver");

  const periodIdInput = useId();
  const dimensionInput = useId();
  const indicatorInput = useId();
  const fromInput = useId();
  const toInput = useId();

  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [periodId, setPeriodId] = useState("");
  const [dimension, setDimension] = useState<WellbeingDimension | "">("");
  const [indicator, setIndicator] = useState<WellbeingIndicatorKey | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<WellbeingIndicator[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const invalidDateRange = Boolean(from && to && from > to);

  const availableIndicators = useMemo(
    () => (dimension ? INDICATORS.filter((item) => item.dimension === dimension) : INDICATORS),
    [dimension],
  );

  useEffect(() => {
    if (!isOpen || !canView) return;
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
  }, [isOpen, canView]);

  useEffect(() => {
    if (!isOpen || !canView || invalidDateRange) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    trackingRecordService
      .listBeneficiaryWellbeingHistory(
        studentId,
        {
          page,
          limit: 10,
          periodId: periodId || undefined,
          dimension: dimension || undefined,
          indicator: indicator || undefined,
          from: from || undefined,
          to: to || undefined,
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
          setError(errorText(cause, "No se pudo consultar el historial de bienestar."));
          setLoading(false);
        },
      );
    return () => controller.abort();
  }, [isOpen, canView, invalidDateRange, studentId, page, periodId, dimension, indicator, from, to, attempt]);

  const periodCodeOf = useMemo(() => {
    const map = new Map(periods.map((period) => [period.id, period.code]));
    return (id?: string) => (id ? map.get(id) ?? "—" : "—");
  }, [periods]);

  const hasFilters = Boolean(periodId || dimension || indicator || from || to);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      fixedHeader
      fixedHeight
      title="Historial de indicadores de bienestar"
      description={studentName}
      footer={
        <div className="flex w-full justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      {!canView ? (
        <EmptyState
          title="Información restringida"
          description="Tu rol no tiene acceso a los indicadores históricos de bienestar."
        />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-3 rounded-[16px] border border-line bg-surface-2 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="grid gap-1">
              <label htmlFor={periodIdInput} className="field-label mb-0">
                Periodo
              </label>
              <select
                id={periodIdInput}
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
              <label htmlFor={dimensionInput} className="field-label mb-0">
                Dimensión
              </label>
              <select
                id={dimensionInput}
                className="input"
                value={dimension}
                onChange={(event) => {
                  const nextDim = event.target.value as WellbeingDimension | "";
                  setDimension(nextDim);
                  if (
                    nextDim &&
                    indicator &&
                    !INDICATORS.some((item) => item.key === indicator && item.dimension === nextDim)
                  ) {
                    setIndicator("");
                  }
                  setPage(1);
                }}
              >
                <option value="">Todas las dimensiones</option>
                <option value="WELLBEING">{DIMENSION_LABELS.WELLBEING}</option>
                <option value="LIFE_PROJECT">{DIMENSION_LABELS.LIFE_PROJECT}</option>
              </select>
            </div>

            <div className="grid gap-1">
              <label htmlFor={indicatorInput} className="field-label mb-0">
                Indicador
              </label>
              <select
                id={indicatorInput}
                className="input"
                value={indicator}
                onChange={(event) => {
                  setIndicator(event.target.value as WellbeingIndicatorKey | "");
                  setPage(1);
                }}
              >
                <option value="">Todos los indicadores</option>
                {availableIndicators.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1">
              <label htmlFor={fromInput} className="field-label mb-0">
                Desde
              </label>
              <input
                id={fromInput}
                type="date"
                className="input"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="grid gap-1">
              <label htmlFor={toInput} className="field-label mb-0">
                Hasta
              </label>
              <input
                id={toInput}
                type="date"
                className="input"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="flex items-end">
              <Button
                variant="secondary"
                className="w-full"
                disabled={!hasFilters}
                onClick={() => {
                  setPeriodId("");
                  setDimension("");
                  setIndicator("");
                  setFrom("");
                  setTo("");
                  setPage(1);
                }}
              >
                Limpiar filtros
              </Button>
            </div>
          </div>

          {invalidDateRange && (
            <p role="alert" className="rounded-[12px] bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              La fecha «Desde» no puede ser posterior a la fecha «Hasta».
            </p>
          )}

          {error ? (
            <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
          ) : loading ? (
            <div role="status" aria-label="Cargando historial de bienestar" className="grid gap-2">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-20 w-full rounded-[14px]" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-[16px] border border-line bg-surface-2">
              <EmptyState
                icon={<HeartPulse size={22} aria-hidden />}
                title="Sin mediciones registradas"
                description={
                  hasFilters
                    ? "No hay indicadores de bienestar para los filtros seleccionados."
                    : "Aún no se han registrado indicadores de bienestar o proyecto de vida para este estudiante."
                }
              />
            </div>
          ) : (
            <div className="grid gap-3">
              <ul className="grid gap-2.5">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                          {indicatorTitleOf(item.indicator)}
                        </p>
                        <p className="tnum mt-0.5 text-xs text-muted">
                          {DIMENSION_LABELS[item.dimension]} · Periodo {periodCodeOf(item.periodId)} · Medición{" "}
                          {item.cycle} · {formatDateTime(item.createdAt ?? item.updatedAt)}
                        </p>
                      </div>
                      <StatusDot tone={valueTone(item)}>{indicatorValueLabel(item)}</StatusDot>
                    </div>
                    {item.notes && (
                      <p className="rounded-[10px] bg-surface px-3 py-2 text-xs whitespace-pre-line text-ink [overflow-wrap:anywhere]">
                        {item.notes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>

              {meta && <Pager meta={meta} onChange={setPage} />}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
