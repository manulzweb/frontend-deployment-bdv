import { useEffect, useId, useMemo, useState } from "react";
import { ClipboardList, Eye, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { iesDelUsuario, tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { Pager } from "~/modules/periods/components/PeriodData";
import { displayWindowName } from "~/modules/periods/utils/date";
import { programService } from "~/modules/programs/services/programService";
import type { Program } from "~/modules/programs/types/program.types";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  Surface,
} from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import {
  SELF_REPORT_TREND_BADGES,
  SelfReportDetailModal,
} from "./components/SelfReportDetailModal";
import {
  selfReportService,
  type SelfReportExportFormat,
  type SelfReportSummary,
} from "./selfReportService";

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export function SelfReportsManagementView() {
  const usuario = useUsuario();
  const canView = tienePermiso(usuario, "reportes:ver") && usuario?.rol !== "ESTUDIANTE";
  const canExport = tienePermiso(usuario, "exportar");
  const isAdmin = usuario?.rol === "ADMIN";
  const isGlobal = usuario?.alcance.tipo === "GLOBAL";
  const scopedIesId = iesDelUsuario(usuario) ?? "";

  const docInputId = useId();
  const fromInputId = useId();
  const toInputId = useId();
  const iesSelectId = useId();
  const programSelectId = useId();
  const formatSelectId = useId();

  const { institutions } = useInstitutions(canView && isGlobal);

  const [documentNumber, setDocumentNumber] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedIesId, setSelectedIesId] = useState("");
  const [programId, setProgramId] = useState("");
  const [programs, setPrograms] = useState<Program[]>([]);
  const [programsLoading, setProgramsLoading] = useState(false);

  const [exportFormat, setExportFormat] = useState<SelfReportExportFormat>("SUMMARY");
  const [exporting, setExporting] = useState(false);
  const submitOnce = useSingleSubmission();

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<SelfReportSummary[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);

  const effectiveIesId = isGlobal ? selectedIesId : scopedIesId;
  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  useEffect(() => {
    if (!canView || !effectiveIesId) {
      setPrograms([]);
      setProgramsLoading(false);
      return;
    }
    let active = true;
    setProgramsLoading(true);
    programService
      .listForInstitution({ iesId: effectiveIesId })
      .then((loaded) => {
        if (!active) return;
        setPrograms([...loaded].sort((a, b) => a.name.localeCompare(b.name, "es")));
      })
      .catch(() => {
        if (active) setPrograms([]);
      })
      .finally(() => {
        if (active) setProgramsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canView, effectiveIesId]);

  useEffect(() => {
    if (!canView || invalidDateRange) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    selfReportService
      .list(
        {
          page,
          limit: 20,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          documentNumber: documentNumber.trim() || undefined,
          iesId: isGlobal ? selectedIesId || undefined : undefined,
          programId: programId || undefined,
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
          setError(errorText(cause, "No se pudieron consultar los autorreportes."));
          setLoading(false);
        },
      );
    return () => controller.abort();
  }, [canView, invalidDateRange, page, dateFrom, dateTo, documentNumber, isGlobal, selectedIesId, programId, attempt]);

  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [institutions],
  );

  const hasFilters = Boolean(
    documentNumber.trim() || dateFrom || dateTo || (isGlobal && selectedIesId) || programId,
  );

  async function handleExport() {
    if (invalidDateRange) {
      toast.error("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }
    const format: SelfReportExportFormat = isAdmin ? exportFormat : "SUMMARY";
    await submitOnce(async () => {
      setExporting(true);
      try {
        await selfReportService.exportExcel({
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          documentNumber: documentNumber.trim() || undefined,
          iesId: isGlobal ? selectedIesId || undefined : undefined,
          programId: programId || undefined,
          format,
        });
        toast.success(
          format === "DETAILED"
            ? "Excel detallado de autorreportes descargado."
            : "Excel de autorreportes descargado.",
        );
      } catch (cause) {
        toast.error(errorText(cause, "No se pudo exportar el archivo de autorreportes."));
      } finally {
        setExporting(false);
      }
    });
  }

  if (!canView) {
    return (
      <div className="grid gap-5">
        <PageHeader title="Autorreportes" subtitle="Consulta de autorreportes de bienestar." />
        <Surface className="p-6">
          <EmptyState
            title="Sin acceso a esta sección"
            description="Tu rol no tiene permisos para consultar el histórico general de autorreportes."
          />
        </Surface>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Gestión académica"
        title="Autorreportes"
        subtitle={
          isAdmin
            ? "Consulta los autorreportes enviados, revisa las respuestas detalladas y exporta resúmenes o matrices por pregunta."
            : "Consulta el histórico y la tendencia de los autorreportes dentro de tu alcance y descarga resúmenes en Excel."
        }
        actions={
          canExport ? (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {isAdmin && (
                <select
                  id={formatSelectId}
                  aria-label="Formato de exportación"
                  className="input w-full sm:w-auto"
                  value={exportFormat}
                  disabled={exporting}
                  onChange={(event) => setExportFormat(event.target.value as SelfReportExportFormat)}
                >
                  <option value="SUMMARY">Resumen (Excel)</option>
                  <option value="DETAILED">Detallado por pregunta</option>
                </select>
              )}
              <Button
                variant="primary"
                disabled={exporting || invalidDateRange}
                onClick={() => void handleExport()}
              >
                <FileSpreadsheet size={16} aria-hidden />
                {exporting ? "Exportando…" : "Exportar Excel"}
              </Button>
            </div>
          ) : undefined
        }
      />

      <Surface className="grid gap-3 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <div className="grid gap-1">
            <label htmlFor={docInputId} className="field-label mb-0">
              Documento
            </label>
            <input
              id={docInputId}
              type="text"
              className="input tnum"
              placeholder="Ej. 1094000001"
              value={documentNumber}
              onChange={(event) => {
                setDocumentNumber(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="grid gap-1">
            <label htmlFor={fromInputId} className="field-label mb-0">
              Desde
            </label>
            <input
              id={fromInputId}
              type="date"
              className="input"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(event) => {
                setDateFrom(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="grid gap-1">
            <label htmlFor={toInputId} className="field-label mb-0">
              Hasta
            </label>
            <input
              id={toInputId}
              type="date"
              className="input"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(event) => {
                setDateTo(event.target.value);
                setPage(1);
              }}
            />
          </div>

          {isGlobal && (
            <div className="grid gap-1">
              <label htmlFor={iesSelectId} className="field-label mb-0">
                Institución (IES)
              </label>
              <select
                id={iesSelectId}
                className="input"
                value={selectedIesId}
                onChange={(event) => {
                  setSelectedIesId(event.target.value);
                  setProgramId("");
                  setPage(1);
                }}
              >
                <option value="">Todas las instituciones</option>
                {sortedInstitutions.map((ies) => (
                  <option key={ies.id} value={ies.id}>
                    {ies.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-1">
            <label htmlFor={programSelectId} className="field-label mb-0">
              Programa
            </label>
            <select
              id={programSelectId}
              className="input"
              value={programId}
              disabled={!effectiveIesId || programsLoading}
              onChange={(event) => {
                setProgramId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">
                {!effectiveIesId
                  ? "Elige una IES primero"
                  : programsLoading
                    ? "Cargando programas…"
                    : "Todos los programas"}
              </option>
              {programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="tnum text-xs text-muted">
            {loading
              ? "Consultando autorreportes…"
              : meta
                ? `${meta.total} ${meta.total === 1 ? "autorreporte encontrado" : "autorreportes encontrados"}`
                : "Sin resultados"}
          </p>
          <Button
            variant="secondary"
            disabled={!hasFilters}
            onClick={() => {
              setDocumentNumber("");
              setDateFrom("");
              setDateTo("");
              setSelectedIesId("");
              setProgramId("");
              setPage(1);
            }}
          >
            Limpiar filtros
          </Button>
        </div>

        {invalidDateRange && (
          <p role="alert" className="rounded-[12px] bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            La fecha «Desde» no puede ser posterior a la fecha «Hasta».
          </p>
        )}
      </Surface>

      {error ? (
        <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : loading ? (
        <Surface className="grid gap-2 p-4">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-[14px]" />
          ))}
        </Surface>
      ) : items.length === 0 ? (
        <Surface className="p-6">
          <EmptyState
            icon={<ClipboardList size={22} aria-hidden />}
            title="Sin autorreportes registrados"
            description={
              hasFilters
                ? "No hay envíos que coincidan con los filtros seleccionados."
                : "Cuando los estudiantes diligencien un autorreporte en una ventana activa aparecerán aquí."
            }
          />
        </Surface>
      ) : (
        <Surface className="overflow-hidden p-0">
          <ul className="list-group rounded-none shadow-none md:hidden">
            {items.map((item) => (
              <li key={item.id} className="list-row flex-col items-stretch gap-2.5 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">
                      {item.fullName ?? "Estudiante"}
                    </p>
                    <p className="tnum text-xs text-muted">
                      Doc. {item.documentNumber ?? "—"} · {formatDateTime(item.submittedAt)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">
                      {[item.iesName, item.programName].filter(Boolean).join(" · ") || "Sin IES/programa"}
                    </p>
                  </div>
                  {item.trend ? (
                    <StatusBadge status={item.trend} options={SELF_REPORT_TREND_BADGES} />
                  ) : (
                    <span className="text-xs text-muted">Sin clasificación</span>
                  )}
                </div>
                <Button variant="secondary" className="w-full" onClick={() => setDetailId(item.id)}>
                  <Eye size={16} aria-hidden />
                  Ver detalle
                </Button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] text-left text-sm">
              <caption className="sr-only">Listado de autorreportes enviados</caption>
              <thead className="bg-surface-2 text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-3 font-semibold">Estudiante</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Documento</th>
                  <th scope="col" className="px-4 py-3 font-semibold">IES / Programa</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Fecha</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Tendencia</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-surface-2">
                    <th scope="row" className="px-4 py-3 font-semibold text-ink [overflow-wrap:anywhere]">
                      {item.fullName ?? "Estudiante"}
                      <span className="mt-0.5 block text-xs font-normal text-muted">
                        {displayWindowName(item.windowName)}
                      </span>
                    </th>
                    <td className="tnum px-4 py-3 text-ink whitespace-nowrap">
                      {item.documentNumber ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted [overflow-wrap:anywhere]">
                      <span className="block font-medium text-ink">{item.iesName ?? "—"}</span>
                      <span className="block">{item.programName ?? "—"}</span>
                    </td>
                    <td className="tnum px-4 py-3 text-xs text-muted whitespace-nowrap">
                      {formatDateTime(item.submittedAt)}
                    </td>
                    <td className="px-4 py-3">
                      {item.trend ? (
                        <StatusBadge status={item.trend} options={SELF_REPORT_TREND_BADGES} />
                      ) : (
                        <span className="text-xs text-muted">Sin clasificación</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" onClick={() => setDetailId(item.id)}>
                        <Eye size={16} aria-hidden />
                        Ver detalle
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && <Pager meta={meta} onChange={setPage} />}
        </Surface>
      )}

      <SelfReportDetailModal reportId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}
