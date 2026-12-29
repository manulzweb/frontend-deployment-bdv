import { useCallback, useEffect, useState } from "react";
import { Award, ChevronRight, ClipboardList, GraduationCap } from "lucide-react";
import { Link } from "react-router";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { alertText } from "~/modules/alerts/utils/alertText";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { Pager } from "~/modules/periods/components/PeriodData";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { BottomSheet } from "~/shared/ui/Sheet";
import {
  Button,
  EmptyState,
  ErrorState,
  SearchField,
  Skeleton,
  Surface,
} from "~/shared/ui/primitives";
import {
  IMPROVEMENT_PLAN_STATUS_BADGES,
  PROMOTION_RESULT_BADGES,
  PROMOTION_RESULT_OPTIONS,
} from "../constants/promotions";
import { promotionService } from "../services/promotionService";
import type {
  ImprovementPlan,
  PromotionItem,
  PromotionResult,
} from "../types/promotion.types";
import { promotionErrorMessage } from "../utils/apiMessages";
import { RuleListCard } from "./RuleListCard";

interface PromotionsHistoryViewProps {
  periods: AcademicPeriod[];
  institutions: Institution[];
  showInstitutionFilter: boolean;
  isStudentView: boolean;
  selectedPeriodId: string;
  onSelectedPeriodChange: (periodId: string) => void;
  selectedIesId: string;
  onSelectedIesChange: (iesId: string) => void;
  revision: number;
  onChanged: () => void;
}

export function PromotionsHistoryView({
  periods,
  institutions,
  showInstitutionFilter,
  isStudentView,
  selectedPeriodId,
  onSelectedPeriodChange,
  selectedIesId,
  onSelectedIesChange,
  revision,
  onChanged,
}: PromotionsHistoryViewProps) {
  const user = useUsuario();
  const canOpenAlerts = puedeNavegar(user, "/alertas");

  const [search, setSearch] = useState("");
  const [querySearch, setQuerySearch] = useState("");
  const [resultFilter, setResultFilter] = useState<PromotionResult | "">("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PromotionItem[]>([]);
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

  const [detailItem, setDetailItem] = useState<PromotionItem | null>(null);
  const [improvementPlan, setImprovementPlan] = useState<ImprovementPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planReload, setPlanReload] = useState(0);

  useEffect(() => {
    if (querySearch === search.trim()) return;
    const timer = setTimeout(() => {
      setQuerySearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, querySearch]);

  const loadHistory = useCallback(
    (signal: AbortSignal) =>
      promotionService.listHistory(
        {
          page,
          limit: 15,
          periodId: selectedPeriodId || undefined,
          iesId: selectedIesId || undefined,
          result: resultFilter || undefined,
          search: querySearch || undefined,
        },
        signal,
      ),
    [page, selectedPeriodId, selectedIesId, resultFilter, querySearch],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    loadHistory(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.data);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setItems([]);
        setMeta(null);
        setError(promotionErrorMessage(err, "No se pudo cargar el historial de promociones."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadHistory, revision]);

  useEffect(() => {
    if (!detailItem) {
      setImprovementPlan(null);
      setPlanLoading(false);
      setPlanError(null);
      return;
    }

    const controller = new AbortController();
    setPlanLoading(true);
    setPlanError(null);
    setImprovementPlan(null);

    promotionService
      .getImprovementPlan(detailItem.id, controller.signal)
      .then((plan) => {
        if (!controller.signal.aborted) setImprovementPlan(plan);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setPlanError(
            promotionErrorMessage(err, "No se pudo consultar el plan de mejora asociado."),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPlanLoading(false);
      });

    return () => controller.abort();
  }, [detailItem, planReload]);

  return (
    <div className="grid gap-5">
      {!isStudentView && (
        <Surface className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
          <SearchField
            label="Buscar estudiante"
            placeholder="Nombre o documento..."
            value={search}
            onChange={setSearch}
          />

          <label className="grid gap-1">
            <span className="sr-only">Periodo</span>
            <select
              aria-label="Periodo"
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
                  {period.code}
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
            <span className="sr-only">Resultado</span>
            <select
              aria-label="Resultado"
              value={resultFilter}
              onChange={(e) => {
                setResultFilter(e.target.value as PromotionResult | "");
                setPage(1);
              }}
              className="input"
            >
              <option value="">Todos los resultados</option>
              {PROMOTION_RESULT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </Surface>
      )}

      {error ? (
        <ErrorState message={error} onRetry={onChanged} />
      ) : loading ? (
        <Surface className="grid gap-3 p-5">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-14" />
        </Surface>
      ) : items.length === 0 ? (
        <Surface className="p-4">
          <EmptyState
            icon={<GraduationCap size={26} aria-hidden />}
            title="Aún no hay promociones ejecutadas"
            description="Cuando se ejecuten promociones aparecerá aquí el registro histórico de semestre y graduación."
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
                  <div className="grid min-w-0 flex-1 gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="truncate text-ink">{item.beneficiaryName}</strong>
                      <StatusBadge status={item.result} options={PROMOTION_RESULT_BADGES} />
                    </div>
                    <p className="tnum text-xs text-muted">
                      {item.periodCode} · Semestre {item.previousSemester} → {item.newSemester}
                      {item.graduated && " · Egresado"}
                    </p>
                    {item.result === "NOT_PROMOTED" && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary">
                        <ClipboardList size={13} aria-hidden /> Ver detalle y plan de mejora
                      </span>
                    )}
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="tnum w-full min-w-[900px] [overflow-wrap:break-word] text-left text-sm [&_td]:px-4 [&_th]:px-4 [&_th]:py-3.5">
              <caption className="sr-only">Historial de promociones ejecutadas</caption>
              <thead className="bg-surface-2 text-xs font-semibold text-muted">
                <tr>
                  <th scope="col">Estudiante</th>
                  {showInstitutionFilter && <th scope="col">Institución</th>}
                  <th scope="col">Programa / Periodo</th>
                  <th scope="col">Progresión</th>
                  <th scope="col">Resultado</th>
                  <th scope="col">Responsable</th>
                  <th scope="col" className="text-right">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-t border-line hover:bg-surface-2/70">
                    <td>
                      <p className="font-semibold text-ink">{item.beneficiaryName}</p>
                      <p className="text-xs text-muted">Doc. {item.documentNumber}</p>
                    </td>
                    {showInstitutionFilter && <td className="text-muted">{item.iesName}</td>}
                    <td>
                      <p className="font-medium text-ink">{item.programName}</p>
                      <p className="text-xs text-muted">{item.periodCode}</p>
                    </td>
                    <td>
                      <span className="font-semibold text-ink">
                        Semestre {item.previousSemester} → {item.newSemester}
                      </span>
                      {item.graduated && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-secondary">
                          <Award size={13} aria-hidden /> Egresado
                        </span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={item.result} options={PROMOTION_RESULT_BADGES} />
                    </td>
                    <td>
                      <p className="text-ink">{item.registeredByName ?? "Sistema"}</p>
                      <p className="text-xs text-muted">{formatDateTime(item.createdAt)}</p>
                    </td>
                    <td className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {item.result === "NOT_PROMOTED" && (
                          <Button variant="secondary" onClick={() => setDetailItem(item)}>
                            <ClipboardList size={14} /> Plan de mejora
                          </Button>
                        )}
                        <Button variant="ghost" onClick={() => setDetailItem(item)}>
                          Ver
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && <Pager meta={meta} onChange={setPage} />}
        </Surface>
      )}

      {detailItem && (
        <BottomSheet
          open
          wide
          onOpenChange={(open) => {
            if (!open) setDetailItem(null);
          }}
          title="Registro de promoción"
          description={`${detailItem.beneficiaryName} · Periodo ${detailItem.periodCode}`}
        >
          <div className="grid gap-4">
            <dl className="tnum grid gap-2.5 rounded-[16px] border border-line bg-surface-2 p-4 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Institución</dt>
                <dd className="font-medium text-ink">{detailItem.iesName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Programa</dt>
                <dd className="font-medium text-ink">{detailItem.programName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Avance</dt>
                <dd className="font-semibold text-ink">
                  Semestre {detailItem.previousSemester} → {detailItem.newSemester}
                  {detailItem.graduated && " (Egresado)"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Resultado</dt>
                <dd>
                  <StatusBadge status={detailItem.result} options={PROMOTION_RESULT_BADGES} />
                </dd>
              </div>
              {detailItem.approvedByName && (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Excepción aprobada por</dt>
                  <dd className="font-medium text-ink">{detailItem.approvedByName}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Fecha de ejecución</dt>
                <dd className="text-ink">{formatDateTime(detailItem.createdAt)}</dd>
              </div>
            </dl>

            <div className="grid gap-2.5 rounded-[16px] border border-line bg-surface p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <ClipboardList size={15} className="text-secondary" aria-hidden />
                  Plan de mejora
                </h3>
                {improvementPlan && (
                  <StatusBadge
                    status={improvementPlan.status === "CLOSED" ? "CLOSED" : "OPEN"}
                    options={IMPROVEMENT_PLAN_STATUS_BADGES}
                  />
                )}
              </div>

              {planLoading ? (
                <Skeleton className="h-16" />
              ) : planError ? (
                <ErrorState message={planError} onRetry={() => setPlanReload((n) => n + 1)} />
              ) : improvementPlan ? (
                <div className="grid gap-2">
                  <p className="tnum text-xs font-medium text-muted">
                    Semestre {improvementPlan.semester}
                  </p>
                  <p className="text-sm text-ink">{alertText(improvementPlan.description)}</p>
                  {canOpenAlerts && (
                    <div className="pt-1">
                      <Link
                        to="/alertas"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"
                      >
                        Ir a Alertas →
                      </Link>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted">
                  Esta promoción no requirió un plan de mejora.
                </p>
              )}
            </div>

            {detailItem.notes && (
              <div className="rounded-[14px] border border-line bg-surface px-4 py-3 text-sm">
                <p className="text-xs font-semibold text-muted">Notas de promoción</p>
                <p className="mt-1 text-ink">{detailItem.notes}</p>
              </div>
            )}

            <RuleListCard rules={detailItem.evaluatedRules} />
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
