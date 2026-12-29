import { useCallback, useEffect, useState } from "react";
import { Check, FileWarning, X } from "lucide-react";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { Pager } from "~/modules/periods/components/PeriodData";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import {
  Button,
  EmptyState,
  ErrorState,
  SearchField,
  Skeleton,
  Surface,
} from "~/shared/ui/primitives";
import {
  EXCEPTION_STATUS_BADGES,
  EXCEPTION_STATUS_OPTIONS,
} from "../constants/promotions";
import { promotionService } from "../services/promotionService";
import type {
  PromotionExceptionItem,
  PromotionExceptionStatus,
} from "../types/promotion.types";
import { promotionErrorMessage } from "../utils/apiMessages";
import { ReviewExceptionModal } from "./ReviewExceptionModal";

interface ExceptionsTrayViewProps {
  periods: AcademicPeriod[];
  institutions: Institution[];
  showInstitutionFilter: boolean;
  canApproveException: boolean;
  selectedPeriodId: string;
  onSelectedPeriodChange: (periodId: string) => void;
  selectedIesId: string;
  onSelectedIesChange: (iesId: string) => void;
  revision: number;
  onChanged: () => void;
}

export function ExceptionsTrayView({
  periods,
  institutions,
  showInstitutionFilter,
  canApproveException,
  selectedPeriodId,
  onSelectedPeriodChange,
  selectedIesId,
  onSelectedIesChange,
  revision,
  onChanged,
}: ExceptionsTrayViewProps) {
  const [search, setSearch] = useState("");
  const [querySearch, setQuerySearch] = useState("");
  const [status, setStatus] = useState<PromotionExceptionStatus | "">("PENDING");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PromotionExceptionItem[]>([]);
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
  const [reviewTarget, setReviewTarget] = useState<{
    item: PromotionExceptionItem;
    mode: "approve" | "reject";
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
      promotionService.listExceptions(
        {
          page,
          limit: 15,
          periodId: selectedPeriodId || undefined,
          iesId: selectedIesId || undefined,
          status: status || undefined,
          search: querySearch || undefined,
        },
        signal,
      ),
    [page, selectedPeriodId, selectedIesId, status, querySearch],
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
        setError(promotionErrorMessage(err, "No se pudieron cargar las solicitudes de excepción."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadList, revision]);

  return (
    <div className="grid gap-5">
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
          <span className="sr-only">Estado de la excepción</span>
          <select
            aria-label="Estado de la excepción"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as PromotionExceptionStatus | "");
              setPage(1);
            }}
            className="input"
          >
            <option value="">Todos los estados</option>
            {EXCEPTION_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </Surface>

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
            icon={<FileWarning size={26} aria-hidden />}
            title="Sin solicitudes de excepción"
            description="No hay excepciones que coincidan con los filtros actuales."
          />
        </Surface>
      ) : (
        <Surface className="overflow-hidden">
          <ul className="list-group lg:hidden">
            {items.map((item) => (
              <li key={item.id} className="grid gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-ink">{item.beneficiaryName}</strong>
                    <p className="text-xs text-muted">
                      {item.iesName} · {item.programName} · {item.periodCode}
                    </p>
                  </div>
                  <StatusBadge status={item.status} options={EXCEPTION_STATUS_BADGES} />
                </div>
                <p className="text-sm text-ink">{item.reason}</p>
                {item.reviewComment && (
                  <p className="text-xs text-muted">
                    Observación: <span className="text-ink">{item.reviewComment}</span>
                  </p>
                )}
                {canApproveException && item.status === "PENDING" && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => setReviewTarget({ item, mode: "approve" })}
                    >
                      <Check size={15} /> Aprobar
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => setReviewTarget({ item, mode: "reject" })}
                    >
                      <X size={15} /> Rechazar
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="tnum w-full min-w-[900px] [overflow-wrap:break-word] text-left text-sm [&_td]:px-4 [&_th]:px-4 [&_th]:py-3.5">
              <caption className="sr-only">Bandeja de excepciones de promoción</caption>
              <thead className="bg-surface-2 text-xs font-semibold text-muted">
                <tr>
                  <th scope="col">Estudiante</th>
                  {showInstitutionFilter && <th scope="col">Institución</th>}
                  <th scope="col">Motivo de solicitud</th>
                  <th scope="col">Solicitada</th>
                  <th scope="col">Estado</th>
                  {canApproveException && <th scope="col" className="text-right">Decisión</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-t border-line hover:bg-surface-2/70">
                    <td>
                      <p className="font-semibold text-ink">{item.beneficiaryName}</p>
                      <p className="text-xs text-muted">
                        Doc. {item.documentNumber} · {item.programName} ({item.periodCode})
                      </p>
                    </td>
                    {showInstitutionFilter && <td className="text-muted">{item.iesName}</td>}
                    <td className="max-w-md">
                      <p className="text-ink">{item.reason}</p>
                      {item.reviewComment && (
                        <p className="mt-1 text-xs text-muted">
                          Respuesta: <span className="text-ink">{item.reviewComment}</span>
                        </p>
                      )}
                    </td>
                    <td>
                      <p className="text-ink">{item.requestedByName ?? "Institución"}</p>
                      <p className="text-xs text-muted">{formatDateTime(item.requestedAt)}</p>
                    </td>
                    <td>
                      <StatusBadge status={item.status} options={EXCEPTION_STATUS_BADGES} />
                    </td>
                    {canApproveException && (
                      <td>
                        {item.status === "PENDING" ? (
                          <div className="flex justify-end gap-2">
                            <Button
                              onClick={() => setReviewTarget({ item, mode: "approve" })}
                            >
                              <Check size={14} /> Aprobar
                            </Button>
                            <Button
                              variant="danger"
                              onClick={() => setReviewTarget({ item, mode: "reject" })}
                            >
                              <X size={14} /> Rechazar
                            </Button>
                          </div>
                        ) : (
                          <span className="block text-right text-xs text-muted">
                            {item.reviewedByName ? `Por ${item.reviewedByName}` : "Revisada"}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && <Pager meta={meta} onChange={setPage} />}
        </Surface>
      )}

      {reviewTarget && (
        <ReviewExceptionModal
          exceptionItem={reviewTarget.item}
          mode={reviewTarget.mode}
          onClose={() => setReviewTarget(null)}
          onReviewed={() => {
            setReviewTarget(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
