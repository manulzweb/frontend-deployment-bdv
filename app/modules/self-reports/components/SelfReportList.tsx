import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { ChevronRight, ClipboardList, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { iesDelUsuario, tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { usePrograms } from "~/modules/students/hooks/usePrograms";
import { formatDateTime, plural, todayInBogota } from "~/modules/students/utils/format";
import { missingAlertPath } from "~/modules/alerts/utils/missingAlertPath";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { loadPeriods } from "~/shell/data";
import { FilterField, FilterPanel, FilterSearch, FilterSelect } from "~/shared/ui/FilterPanel";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { SelfReportDetailModal } from "./SelfReportDetailModal";
import { STATUS_BADGES, type SubmissionStatus } from "../constants/statusBadges";
import {
  exportErrorText, filtersError, iesSelfReportService, MAX_DOCUMENT, NO_FILTERS, PAGE_SIZE, selfReportErrorText,
  type ExportFormat, type IesSelfReport, type MissingSelfReport, type SelfReportFilters,
} from "../services/iesSelfReportService";

type ListFilters = SelfReportFilters & { status: SubmissionStatus | "ALL" };

interface Result { missing: MissingSelfReport[]; submitted: IesSelfReport[]; missingTotal: number; submittedTotal: number }
/** What a row shows, whether it is a report or a student who did not submit it. */
interface Row {
  id: string; status: SubmissionStatus; when: string; fullName: string; documentNumber: string; iesName: string; programName: string;
  label: string; open: () => void;
}

/** Self-reports submitted and the students who did not submit theirs, in one table with an "Estado" filter. Only the administrator reaches the answers, in the detail and in the DETAILED file. */
export function SelfReportList() {
  const me = useUsuario();
  const isGlobal = me?.alcance.tipo === "GLOBAL";
  // Same rule as the backend, which also enforces it.
  const canSeeAnswers = me?.rol === "ADMIN" && tienePermiso(me, "exportar");
  // Who is missing comes from the list of students, which needs its own permission.
  const canSeeMissing = tienePermiso(me, "estudiantes:consultar");
  const defaults: ListFilters = { ...NO_FILTERS, status: canSeeMissing ? "ALL" : "SUBMITTED" };
  const { institutions, nameOf } = useInstitutions(isGlobal);
  const { programs, programName, error: programsError } = usePrograms(iesDelUsuario(me) ?? "", Boolean(me));

  const [draft, setDraft] = useState(defaults);
  const [filters, setFilters] = useState(defaults);
  // The missing ones take several requests: they are loaded once per search, not on every page or status.
  const missingCache = useRef<{ key: string; items: MissingSelfReport[] } | null>(null);
  const [filterError, setFilterError] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const navigate = useNavigate();

  const change = (next: Partial<ListFilters>) => setDraft((current) => ({ ...current, ...next }));
  const applyFilters = (next: ListFilters) => {
    const problem = filtersError(next);
    setFilterError(problem);
    if (problem) return;
    setDraft(next);
    setFilters(next);
    setPage(1);
  };
  /** The status applies at once; what is being edited in the other fields still waits for "Filtrar". */
  const applyStatus = (status: ListFilters["status"]) => {
    // The dates are of submission, so they do not apply to who has not submitted.
    const next = { status, ...(status === "MISSING" ? { dateFrom: "", dateTo: "" } : {}) };
    change(next);
    setFilters((current) => ({ ...current, ...next }));
    setFilterError("");
    setPage(1);
  };
  const changed = (values: ListFilters) => (Object.keys(defaults) as Array<keyof ListFilters>).some((key) => values[key].trim() !== defaults[key]);
  const filtered = changed({ ...filters, status: defaults.status });
  const clearable = changed(filters) || changed(draft);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    async function load() {
      // Who has not submitted has no submission date, so filtering by date leaves only the submitted ones.
      const withMissing = filters.status !== "SUBMITTED" && !filters.dateFrom && !filters.dateTo;
      let items: MissingSelfReport[] = [];
      if (withMissing) {
        const key = JSON.stringify([revision, filters.iesId, filters.programId, filters.documentNumber]);
        items = missingCache.current?.key === key
          ? missingCache.current.items : await iesSelfReportService.missing(filters, await loadPeriods(), controller.signal);
        if (controller.signal.aborted) return;
        missingCache.current = { key, items };
      }
      const offset = (page - 1) * PAGE_SIZE;
      const found = filters.status === "MISSING"
        ? { missing: items.slice(offset, offset + PAGE_SIZE), submitted: [], submittedTotal: 0 }
        : await iesSelfReportService.combinedPage(items, filters, page, controller.signal);
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, Math.ceil((items.length + found.submittedTotal) / PAGE_SIZE));
      if (page > lastPage) { setPage(lastPage); return; }
      setResult({ ...found, missingTotal: items.length });
      setLoading(false);
    }
    load().catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setResult(null);
      setError(selfReportErrorText(cause, "No se pudieron cargar los autorreportes."));
      setLoading(false);
    });
    return () => controller.abort();
  }, [filters, page, revision]);

  /** Downloads what the list shows: the filters applied, not the ones still being edited. */
  async function download(format: ExportFormat) {
    setExporting(format);
    try {
      const url = URL.createObjectURL(await iesSelfReportService.export(filters, format));
      const link = document.createElement("a");
      link.href = url;
      link.download = `autorreportes${format === "DETAILED" ? "-con-respuestas" : ""}-${todayInBogota()}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      toast.error(exportErrorText(cause));
    } finally {
      setExporting(null);
    }
  }

  const programOptions = (draft.iesId ? programs.filter((program) => program.iesId === draft.iesId) : programs)
    // Without a university, the same program name repeats once per IES.
    .map((program) => ({ value: program.id, label: isGlobal && !draft.iesId ? `${program.name} · ${nameOf(program.iesId)}` : program.name }));
  const formats: Array<{ format: ExportFormat; label: string }> = [
    { format: "SUMMARY", label: "Descargar Excel" },
    ...(canSeeAnswers ? [{ format: "DETAILED" as const, label: "Excel con respuestas" }] : []),
  ];

  const total = result ? result.missingTotal + result.submittedTotal : 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows: Row[] = !result ? [] : [
    ...result.missing.map((item): Row => ({
      id: item.beneficiaryId, status: "MISSING", when: "Sin registro", fullName: item.fullName, documentNumber: item.documentNumber,
      iesName: nameOf(item.iesId), programName: programName(item.programId), label: `Ir a la alerta de ${item.fullName}, sin enviar`,
      // The alert is where the follow-up of who did not submit happens.
      open: () => void navigate(missingAlertPath(item), { state: { missing: { name: item.fullName, windows: item.windows } } }),
    })),
    ...result.submitted.map((item): Row => ({
      id: item.id, status: "SUBMITTED", when: formatDateTime(item.submittedAt), fullName: item.fullName, documentNumber: item.documentNumber,
      iesName: item.iesName ?? "Universidad no disponible", programName: item.programName ?? "Programa no disponible",
      label: `Abrir autorreporte de ${item.fullName}, ${formatDateTime(item.submittedAt)}`,
      open: () => setReportId(item.id),
    })),
  ];
  const title = { ALL: "Autorreportes", SUBMITTED: "Autorreportes enviados", MISSING: "Estudiantes sin enviar" }[filters.status];
  const count = !result || loading ? "Cargando…"
    : filters.status === "ALL" ? `${plural(result.submittedTotal, "enviado")} · ${result.missingTotal} sin enviar`
      : plural(total, filters.status === "MISSING" ? "estudiante" : "autorreporte");
  const empty = filtered
    ? { title: "Sin coincidencias", description: "Ningún registro coincide con los filtros." }
    : filters.status === "MISSING"
      ? { title: "No hay pendientes", description: "Los estudiantes aparecen aquí desde que abre una ventana hasta que envían su autorreporte." }
      : { title: "Aún no hay autorreportes", description: "Aparecerán aquí cuando los estudiantes los envíen." };
  const datesOff = draft.status === "MISSING";
  return (
    <>
      <PageHeader title="Autorreportes"
        subtitle={isGlobal
          ? "Consulta los autorreportes de los estudiantes de todas las universidades y quiénes no los enviaron."
          : "Consulta los autorreportes de los estudiantes de tu institución y quiénes no los enviaron."}
        actions={
          <div className="grid w-full gap-1.5 sm:w-auto sm:justify-items-end">
            <div className="flex flex-wrap gap-2 max-sm:*:flex-auto">
              {formats.map(({ format, label }) => (
                <Button key={format} variant={format === "SUMMARY" ? "primary" : "secondary"} aria-describedby="self-reports-export" disabled={!!exporting || loading || !result?.submittedTotal} onClick={() => void download(format)}>
                  <FileSpreadsheet size={18} aria-hidden />{exporting === format ? "Descargando…" : label}
                </Button>
              ))}
            </div>
            {/* The file never carries the missing ones. */}
            <p id="self-reports-export" className="text-[13px] text-muted">Descargar Excel de autorreportes enviados</p>
          </div>
        } />
      <FilterPanel columns={isGlobal || canSeeMissing ? 5 : 4} onSubmit={() => { applyFilters(draft); setRevision((value) => value + 1); }} error={filterError || programsError} onClear={clearable ? () => applyFilters(defaults) : undefined}>
        {canSeeMissing && (
          <FilterField label="Estado">
            <select className="input" value={draft.status} onChange={(event) => applyStatus(event.target.value as ListFilters["status"])}>
              <option value="ALL">Todos</option>
              <option value="SUBMITTED">Enviados</option>
              <option value="MISSING">Sin enviar</option>
            </select>
          </FilterField>
        )}
        <FilterField label="Desde">
          <input className="input" type="date" disabled={datesOff} value={draft.dateFrom} max={draft.dateTo || undefined}
            onChange={(event) => change({ dateFrom: event.target.value })} />
        </FilterField>
        <FilterField label="Hasta">
          <input className="input" type="date" disabled={datesOff} value={draft.dateTo} min={draft.dateFrom || undefined}
            onChange={(event) => change({ dateTo: event.target.value })} />
        </FilterField>
        <FilterSearch label="Documento" placeholder="Número completo" maxLength={MAX_DOCUMENT} value={draft.documentNumber}
          onChange={(documentNumber) => change({ documentNumber })} />
        {isGlobal && <FilterSelect label="Universidad" value={draft.iesId} onChange={(iesId) => change({ iesId, programId: "" })}
          options={institutions.map((ies) => ({ value: ies.id, label: ies.name }))} />}
        <FilterSelect label="Programa" value={draft.programId} onChange={(programId) => change({ programId })} options={programOptions} />
      </FilterPanel>

      {error && <ErrorState message={error} onRetry={() => setRevision((value) => value + 1)} />}

      {!error && (
        <Surface className="@container overflow-hidden p-0">
          <div className="border-b border-line px-5 py-4 lg:pl-8">
            <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
            <p role="status" className="text-[13px] text-muted">{count}</p>
          </div>

          {!result ? (
            <div className="grid gap-3 p-5 lg:pl-8">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : rows.length === 0 ? (
            <EmptyState icon={<ClipboardList size={24} />} title={empty.title} description={empty.description}
              action={filtered ? <Button variant="secondary" onClick={() => applyFilters({ ...defaults, status: filters.status })}>Limpiar filtros</Button> : undefined} />
          ) : (
            <div aria-busy={loading} className={loading ? "opacity-60" : undefined}>
              <ul className="@min-[740px]:hidden">
                {rows.map((row) => (
                  <li key={row.id} className="border-b border-line last:border-b-0">
                    <button type="button" onClick={row.open} aria-label={row.label}
                      className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
                      <span className="grid min-w-0 flex-1 gap-1 [overflow-wrap:anywhere]">
                        <span className="text-[15px] font-semibold text-ink">{row.fullName}</span>
                        <span className="text-[13px] text-muted">{row.documentNumber} · {isGlobal && `${row.iesName} · `}{row.programName}</span>
                        <span className="text-[13px] text-muted">{row.when}</span>
                        <StatusBadge status={row.status} options={STATUS_BADGES} />
                      </span>
                      <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="hidden @min-[740px]:block">
                <table className="w-full table-fixed text-left text-sm lg:[&_tr>:first-child]:pl-8">
                  <caption className="sr-only">{title}</caption>
                  <thead className="bg-surface-2 text-[13px] font-semibold text-muted">
                    <tr>
                      <th scope="col" className="w-[20%] py-3 pr-3 pl-5">Fecha de envío</th>
                      <th scope="col" className="w-[24%] px-3 py-3">Estudiante</th>
                      <th scope="col" className="w-[14%] px-3 py-3">Documento</th>
                      <th scope="col" className="px-3 py-3">{isGlobal ? "Universidad y programa" : "Programa"}</th>
                      <th scope="col" className="w-[150px] px-3 py-3 text-center">Estado</th>
                      <th scope="col" className="w-12"><span className="sr-only">Abrir</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id} onClick={row.open}
                        className="group cursor-pointer border-t border-line align-middle text-ink transition-colors hover:bg-surface-2">
                        <td className="py-3 pr-3 pl-5 text-[13px] text-muted wrap-anywhere">{row.when}</td>
                        <th scope="row" className="px-3 py-3 text-[14px] font-semibold wrap-anywhere">
                          <button type="button" aria-label={row.label}
                            onClick={(event) => { event.stopPropagation(); row.open(); }} className="min-h-11 rounded-[8px] text-left">
                            {row.fullName}
                          </button>
                        </th>
                        <td className="tnum px-3 py-3 text-[14px] wrap-anywhere">{row.documentNumber}</td>
                        <td className="px-3 py-3 text-[14px] wrap-anywhere">
                          {isGlobal && <span className="block">{row.iesName}</span>}
                          <span className={isGlobal ? "block text-[13px] text-muted" : undefined}>{row.programName}</span>
                        </td>
                        <td className="px-3 py-3 text-center"><StatusBadge status={row.status} options={STATUS_BADGES} /></td>
                        <td className="pr-3">
                          <ChevronRight size={18} aria-hidden className="ml-auto text-muted group-hover:text-ink motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result && totalPages > 1 && (
            <nav aria-label="Paginación" className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 text-[14px] lg:pl-8">
              <span className="text-muted">Página {page} de {totalPages}</span>
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Anterior</Button>
                <Button variant="secondary" disabled={loading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>Siguiente</Button>
              </div>
            </nav>
          )}
        </Surface>
      )}

      <SelfReportDetailModal reportId={reportId} onClose={() => setReportId(null)} />
    </>
  );
}
