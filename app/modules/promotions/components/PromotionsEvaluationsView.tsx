import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, Calculator, ChevronRight, FileWarning, Info, Play, Sliders } from "lucide-react";
import { toast } from "sonner";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { Pager } from "~/modules/periods/components/PeriodData";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { getInitials } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import {
  Button,
  EmptyState,
  ErrorState,
  MetricCard,
  SearchField,
  Skeleton,
  Surface,
} from "~/shared/ui/primitives";
import { notifyDataChanged } from "~/shell/data";
import {
  CLASSIFICATION_OPTIONS,
  EXCEPTION_STATUS_BADGES,
  PROMOTION_CLASSIFICATION_BADGES,
  PROMOTION_RESULT_BADGES,
} from "../constants/promotions";
import { promotionService } from "../services/promotionService";
import type {
  PromotionClassification,
  PromotionEvaluationItem,
} from "../types/promotion.types";
import { promotionErrorMessage } from "../utils/apiMessages";
import { EvaluationDetailSheet } from "./EvaluationDetailSheet";
import { ExceptionRequestModal } from "./ExceptionRequestModal";
import { ExecutePromotionModal } from "./ExecutePromotionModal";
import { ManualAdjustmentModal } from "./ManualAdjustmentModal";

interface PromotionsEvaluationsViewProps {
  periods: AcademicPeriod[];
  institutions: Institution[];
  showInstitutionFilter: boolean;
  canRunPromotion: boolean;
  selectedPeriodId: string;
  onSelectedPeriodChange: (periodId: string) => void;
  selectedIesId: string;
  onSelectedIesChange: (iesId: string) => void;
  revision: number;
  onChanged: () => void;
}

export function PromotionsEvaluationsView({
  periods,
  institutions,
  showInstitutionFilter,
  canRunPromotion,
  selectedPeriodId,
  onSelectedPeriodChange,
  selectedIesId,
  onSelectedIesChange,
  revision,
  onChanged,
}: PromotionsEvaluationsViewProps) {
  const [search, setSearch] = useState("");
  const [querySearch, setQuerySearch] = useState("");
  const [classification, setClassification] = useState<PromotionClassification | "">("");
  const [onlyPending, setOnlyPending] = useState(false);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PromotionEvaluationItem[]>([]);
  const [meta, setMeta] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  const [detailItem, setDetailItem] = useState<PromotionEvaluationItem | null>(null);
  const [adjustItem, setAdjustItem] = useState<PromotionEvaluationItem | null>(null);
  const [exceptionItem, setExceptionItem] = useState<PromotionEvaluationItem | null>(null);
  const [executeTarget, setExecuteTarget] = useState<{
    mode: "single" | "bulk";
    item?: PromotionEvaluationItem;
  } | null>(null);

  useEffect(() => {
    if (querySearch === search.trim()) return;
    const timer = setTimeout(() => {
      setQuerySearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, querySearch]);

  const loadList = useCallback(
    (signal: AbortSignal) =>
      promotionService.listEvaluations(
        {
          page,
          limit: 15,
          periodId: selectedPeriodId || undefined,
          iesId: selectedIesId || undefined,
          classification: classification || undefined,
          pendingExecutionOnly: onlyPending ? true : undefined,
          search: querySearch || undefined,
        },
        signal,
      ),
    [page, selectedPeriodId, selectedIesId, classification, onlyPending, querySearch],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    loadList(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.data);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setItems([]);
        setMeta(null);
        setError(promotionErrorMessage(err, "No se pudieron cargar las evaluaciones de promoción."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadList, revision]);

  const selectedPeriod = periods.find((p) => p.id === selectedPeriodId) ?? null;
  const openPeriods = useMemo(
    () => periods.filter((p) => p.status === "OPEN"),
    [periods],
  );
  const hasClosedPeriods = useMemo(
    () => periods.some((p) => p.status === "CLOSED"),
    [periods],
  );

  const summary = useMemo(() => {
    let eligible = 0;
    let requiresDecision = 0;
    let notEligible = 0;
    for (const item of items) {
      if (item.effectiveClassification === "ELIGIBLE") eligible += 1;
      else if (item.effectiveClassification === "REQUIRES_DECISION") requiresDecision += 1;
      else notEligible += 1;
    }
    return { eligible, requiresDecision, notEligible };
  }, [items]);

  const handleEvaluatePeriod = async () => {
    if (!selectedPeriodId) {
      toast.error("Selecciona primero el periodo académico cerrado que deseas evaluar.");
      return;
    }
    setEvaluating(true);
    try {
      const result = await promotionService.evaluate({
        periodId: selectedPeriodId,
        iesId: selectedIesId || undefined,
      });
      toast.success(
        `Evaluación completada: ${result.evaluatedCount} estudiante(s) evaluados (${result.eligibleCount} aptos, ${result.requiresDecisionCount} requieren decisión).`,
      );
      notifyDataChanged();
      onChanged();
    } catch (err) {
      toast.error(promotionErrorMessage(err, "No se pudo evaluar el periodo seleccionado."));
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Evaluaciones visibles"
          value={meta?.total ?? items.length}
          detail={selectedPeriod ? `Periodo ${selectedPeriod.code}` : "Todos los periodos"}
          loading={loading}
        />
        <MetricCard
          label="Aptos (página)"
          value={summary.eligible}
          tone="accent"
          detail="Cumplen reglas de promoción"
          loading={loading}
        />
        <MetricCard
          label="Requieren decisión"
          value={summary.requiresDecision}
          tone={summary.requiresDecision > 0 ? "warning" : "default"}
          detail="Revisión previa o ajuste"
          loading={loading}
        />
        <MetricCard
          label="No aptos (página)"
          value={summary.notEligible}
          detail="Sujetos a excepción o permanencia"
          loading={loading}
        />
      </div>

      <Surface className="grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SearchField
              label="Buscar estudiante"
              placeholder="Nombre o documento..."
              value={search}
              onChange={setSearch}
            />

            <label className="grid gap-1">
              <span className="sr-only">Periodo académico</span>
              <select
                aria-label="Periodo académico"
                value={selectedPeriodId}
                onChange={(e) => {
                  onSelectedPeriodChange(e.target.value);
                  setPage(1);
                }}
                className="input"
              >
                <option value="">Todos los periodos</option>
                {periods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.code} ({period.status === "CLOSED" ? "Cerrado" : period.status === "OPEN" ? "Abierto" : "Programado"})
                  </option>
                ))}
              </select>
            </label>

            {showInstitutionFilter && (
              <label className="grid gap-1">
                <span className="sr-only">Institución</span>
                <select
                  aria-label="Institución"
                  value={selectedIesId}
                  onChange={(e) => {
                    onSelectedIesChange(e.target.value);
                    setPage(1);
                  }}
                  className="input"
                >
                  <option value="">Todas las instituciones</option>
                  {institutions.map((ies) => (
                    <option key={ies.id} value={ies.id}>
                      {ies.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="grid gap-1">
              <span className="sr-only">Clasificación</span>
              <select
                aria-label="Clasificación"
                value={classification}
                onChange={(e) => {
                  setClassification(e.target.value as PromotionClassification | "");
                  setPage(1);
                }}
                className="input"
              >
                <option value="">Todas las clasificaciones</option>
                {CLASSIFICATION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={onlyPending}
              onChange={(e) => {
                setOnlyPending(e.target.checked);
                setPage(1);
              }}
              className="size-4 rounded border-line accent-secondary"
            />
            Mostrar solo pendientes de ejecutar
          </label>

          {canRunPromotion && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                disabled={
                  evaluating ||
                  !selectedPeriodId ||
                  (selectedPeriod !== null && selectedPeriod.status !== "CLOSED")
                }
                onClick={handleEvaluatePeriod}
              >
                <Calculator size={16} />
                {evaluating ? "Evaluando..." : "Evaluar reglas del periodo"}
              </Button>
              <Button
                disabled={!selectedPeriodId || items.length === 0}
                onClick={() => setExecuteTarget({ mode: "bulk" })}
              >
                <Play size={16} />
                Ejecutar promoción masiva
              </Button>
            </div>
          )}
        </div>

        {canRunPromotion && periods.length > 0 && !hasClosedPeriods && (
          <div className="flex items-start gap-2.5 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5 text-xs text-muted">
            <Info size={15} className="mt-0.5 shrink-0 text-secondary" aria-hidden />
            <span>
              Aún no hay periodos académicos cerrados. Cierra un periodo y sus fichas en «Periodos académicos» o «Cierres» antes de evaluar reglas de promoción.
            </span>
          </div>
        )}

        {canRunPromotion && selectedPeriod && selectedPeriod.status !== "CLOSED" && (
          <div className="flex items-start gap-2.5 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5 text-xs text-muted">
            <Info size={15} className="mt-0.5 shrink-0 text-secondary" aria-hidden />
            <span>
              El periodo seleccionado ({selectedPeriod.code}) no está cerrado. La evaluación y ejecución de promociones solo aplica sobre periodos con estado Cerrado.
            </span>
          </div>
        )}
      </Surface>

      {error ? (
        <ErrorState message={error} onRetry={onChanged} />
      ) : loading ? (
        <Surface className="grid gap-3 p-5">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </Surface>
      ) : items.length === 0 ? (
        <Surface className="p-4">
          <EmptyState
            icon={<Award size={26} aria-hidden />}
            title="Sin evaluaciones de promoción registradas"
            description="Selecciona un periodo cerrado y ejecuta «Evaluar reglas del periodo» para generar las clasificaciones."
          />
        </Surface>
      ) : (
        <Surface className="overflow-hidden">
          <ul className="list-group lg:hidden">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="list-row py-4 text-left"
                  onClick={() => setDetailItem(item)}
                >
                  <div className="grid min-w-0 flex-1 gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="truncate text-base text-ink">{item.beneficiaryName}</strong>
                      <StatusBadge
                        status={item.effectiveClassification}
                        options={PROMOTION_CLASSIFICATION_BADGES}
                      />
                    </div>
                    <p className="text-xs text-muted">
                      {item.programName} · Sem. {item.currentSemester}/{item.programDurationSemesters}
                      {showInstitutionFilter ? ` · ${item.iesName}` : ""}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span className="tnum">Nota: {item.finalGrade !== null ? item.finalGrade.toFixed(2) : "—"}</span>
                      {item.promotion && (
                        <StatusBadge status={item.promotion.result} options={PROMOTION_RESULT_BADGES} />
                      )}
                      {item.exceptionRequest && (
                        <StatusBadge
                          status={item.exceptionRequest.status}
                          options={EXCEPTION_STATUS_BADGES}
                        />
                      )}
                    </div>
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="tnum w-full min-w-[900px] [overflow-wrap:break-word] text-left text-sm [&_td]:px-4 [&_th]:px-4 [&_th]:py-3.5">
              <caption className="sr-only">Evaluaciones de promoción estudiantil</caption>
              <thead className="bg-surface-2 text-xs font-semibold text-muted">
                <tr>
                  <th scope="col">Estudiante</th>
                  {showInstitutionFilter && <th scope="col">Institución</th>}
                  <th scope="col">Programa / Semestre</th>
                  <th scope="col">Nota / Faltas</th>
                  <th scope="col">Clasificación</th>
                  <th scope="col">Excepción / Resultado</th>
                  <th scope="col" className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const promoted = Boolean(item.promotion);
                  const canRequestExc =
                    canRunPromotion &&
                    !promoted &&
                    item.effectiveClassification !== "ELIGIBLE" &&
                    !item.exceptionRequest;

                  return (
                    <tr key={item.id} className="border-t border-line hover:bg-surface-2/70">
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary-soft text-xs font-bold text-secondary">
                            {getInitials(item.beneficiaryName)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink">{item.beneficiaryName}</p>
                            <p className="text-xs text-muted">Doc. {item.documentNumber} · {item.periodCode}</p>
                          </div>
                        </div>
                      </td>
                      {showInstitutionFilter && <td className="text-muted">{item.iesName}</td>}
                      <td>
                        <p className="font-medium text-ink">{item.programName}</p>
                        <p className="text-xs text-muted">
                          Semestre {item.currentSemester} de {item.programDurationSemesters}
                          {item.willGraduateIfPromoted && " · Egresa al promover"}
                        </p>
                      </td>
                      <td>
                        <p className="font-semibold text-ink">
                          {item.finalGrade !== null ? item.finalGrade.toFixed(2) : "—"}
                        </p>
                        <p className="text-xs text-muted">
                          {item.failedSubjects !== null
                            ? `${item.failedSubjects} perdida(s)`
                            : "Sin dato materias"}
                        </p>
                      </td>
                      <td>
                        <StatusBadge
                          status={item.effectiveClassification}
                          options={PROMOTION_CLASSIFICATION_BADGES}
                        />
                        {item.manualAdjustmentReason && (
                          <p className="mt-0.5 text-[11px] text-muted">Ajustado manualmente</p>
                        )}
                      </td>
                      <td>
                        {item.promotion ? (
                          <StatusBadge
                            status={item.promotion.result}
                            options={PROMOTION_RESULT_BADGES}
                          />
                        ) : item.exceptionRequest ? (
                          <StatusBadge
                            status={item.exceptionRequest.status}
                            options={EXCEPTION_STATUS_BADGES}
                          />
                        ) : (
                          <span className="text-xs text-muted">Sin ejecutar</span>
                        )}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            onClick={() => setDetailItem(item)}
                            aria-label={`Ver detalle de ${item.beneficiaryName}`}
                          >
                            Ver
                          </Button>
                          {canRunPromotion && !promoted && (
                            <>
                              <Button
                                variant="ghost"
                                onClick={() => setAdjustItem(item)}
                                title="Ajustar clasificación"
                                aria-label={`Ajustar clasificación de ${item.beneficiaryName}`}
                              >
                                <Sliders size={15} />
                              </Button>
                              {canRequestExc && (
                                <Button
                                  variant="ghost"
                                  onClick={() => setExceptionItem(item)}
                                  title="Solicitar excepción"
                                  aria-label={`Solicitar excepción para ${item.beneficiaryName}`}
                                >
                                  <FileWarning size={15} />
                                </Button>
                              )}
                              <Button
                                variant="secondary"
                                onClick={() => setExecuteTarget({ mode: "single", item })}
                              >
                                <Play size={14} /> Promover
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {meta && <Pager meta={meta} onChange={setPage} />}
        </Surface>
      )}

      {detailItem && (
        <EvaluationDetailSheet
          evaluation={detailItem}
          canRunPromotion={canRunPromotion}
          onClose={() => setDetailItem(null)}
          onAdjust={(item) => {
            setDetailItem(null);
            setAdjustItem(item);
          }}
          onRequestException={(item) => {
            setDetailItem(null);
            setExceptionItem(item);
          }}
          onExecute={(item) => {
            setDetailItem(null);
            setExecuteTarget({ mode: "single", item });
          }}
        />
      )}

      {adjustItem && (
        <ManualAdjustmentModal
          evaluation={adjustItem}
          onClose={() => setAdjustItem(null)}
          onSaved={() => {
            setAdjustItem(null);
            onChanged();
          }}
        />
      )}

      {exceptionItem && (
        <ExceptionRequestModal
          evaluation={exceptionItem}
          onClose={() => setExceptionItem(null)}
          onCreated={() => {
            setExceptionItem(null);
            onChanged();
          }}
        />
      )}

      {executeTarget && (
        <ExecutePromotionModal
          periodId={executeTarget.item?.periodId ?? selectedPeriodId}
          periodCode={
            executeTarget.item?.periodCode ?? selectedPeriod?.code ?? ""
          }
          iesId={executeTarget.item?.iesId ?? (selectedIesId || undefined)}
          openPeriods={openPeriods}
          evaluation={executeTarget.item}
          onClose={() => setExecuteTarget(null)}
          onExecuted={() => {
            setExecuteTarget(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
