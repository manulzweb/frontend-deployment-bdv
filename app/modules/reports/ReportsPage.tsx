import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { periodService } from "~/modules/periods/services/periodService";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { studentService } from "~/modules/students/services/studentService";
import { formatDateTime } from "~/modules/students/utils/format";
import { ApiError } from "~/shared/api/httpClient";
import { Button, PageHeader, Surface } from "~/shared/ui/primitives";
import { reportService, reportStatus, reportTypes, type Report, type ReportFilters } from "./reportService";

const labels = {
  PENDING: "Pendiente", RUNNING: "En proceso", READY: "Listo", DELIVERED: "Ya descargado",
  FAILED: "Falló", EXPIRED: "Vencido", MISSING: "Archivo no disponible",
};
const active = (report: Report) => report.status === "PENDING" || report.status === "RUNNING";

export function ReportsPage() {
  const user = useUsuario();
  if (!tienePermiso(user, "exportar")) return <p>No tienes permiso para exportar reportes.</p>;
  return <Exports key={user!.id} />;
}

function Exports() {
  const user = useUsuario();
  const isGlobal = user?.alcance.tipo === "GLOBAL";
  const { institutions, nameOf } = useInstitutions(true);
  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [institutions],
  );
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [periodsLoaded, setPeriodsLoaded] = useState(false);
  const periodCodes = useMemo(
    () => new Map(periods.map((period) => [period.id, period.code])),
    [periods],
  );

  const [type, setType] = useState<ReportFilters["reportType"]>("COMPLIANCE");
  const [periodId, setPeriodId] = useState("");
  const [iesId, setIesId] = useState("");
  const [year, setYear] = useState("");
  const [cohortYears, setCohortYears] = useState<number[]>(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => current - i);
  });
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof reportService.list>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [consumed, setConsumed] = useState<Partial<Record<string, "DELIVERED" | "MISSING">>>({});
  const refresh = () => setRevision(n => n + 1);

  useEffect(() => {
    let mounted = true;
    periodService.getAll().then(
      (list) => {
        if (!mounted) return;
        setPeriods([...list].sort((a, b) => b.code.localeCompare(a.code, "es", { numeric: true })));
        setPeriodsLoaded(true);
      },
      () => { if (mounted) setPeriodsLoaded(true); },
    );
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      studentService.getAll({ sortBy: "cohortYear", direction: "asc", page: 1, limit: 1 }, controller.signal),
      studentService.getAll({ sortBy: "cohortYear", direction: "desc", page: 1, limit: 1 }, controller.signal),
    ]).then(([oldest, newest]) => {
      if (controller.signal.aborted) return;
      const first = oldest.data[0]?.cohortYear;
      const last = newest.data[0]?.cohortYear;
      if (first === undefined || last === undefined) return;
      const minYear = Math.min(first, last);
      const maxYear = Math.max(first, last, new Date().getFullYear());
      setCohortYears(Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i));
    }, () => {
      // Keeps fallback years if the cohort lookup fails.
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setError("");
    reportService.list(page, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setResult(data);
      if (data.data.some(active)) timer = setTimeout(refresh, 5000);
    }, () => {
      if (!controller.signal.aborted) setError("No se pudieron consultar los reportes.");
    });
    return () => { controller.abort(); clearTimeout(timer); };
  }, [page, revision]);

  const changePage = (next: number) => { setResult(undefined); setPage(next); };
  async function create(filters: ReportFilters) {
    setBusy("create");
    try {
      await reportService.create(filters);
      toast.success("Reporte solicitado. Recibirás un correo cuando esté listo.");
      if (page !== 1) changePage(1);
      else refresh();
    } catch (cause) {
      toast.error(cause instanceof ApiError && cause.status === 409
        ? "Ya tienes un reporte en proceso. Espera a que termine." : "No se pudo solicitar el reporte.");
    } finally { setBusy(""); }
  }

  async function download(report: Report) {
    setBusy(report.id);
    try {
      const file = await reportService.download(report.id);
      if (file === "NOT_FOUND" || file === "UNAVAILABLE") {
        toast.error(file === "NOT_FOUND" ? "Reporte no encontrado." : "El reporte ya no está listo para descargar.");
        refresh();
        return;
      }
      if (file instanceof Blob) {
        const periodCode = report.filters.periodId ? periodCodes.get(report.filters.periodId) : undefined;
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = `${report.filters.reportType.toLowerCase()}${periodCode ? `-${periodCode}` : ""}-${report.createdAt.slice(0, 10)}.xlsx`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
      setConsumed(current => ({ ...current, [report.id]: file instanceof Blob ? "DELIVERED" : file }));
    } catch {
      toast.error("Descarga interrumpida. Puedes reintentar durante las 24 horas siguientes a la generación.");
    } finally { setBusy(""); }
  }

  const blocked = !!busy || result?.data.some(active);
  return (
    <div className="grid gap-6">
      <PageHeader title="Reportes" subtitle="Cada archivo Excel admite una descarga. Si se interrumpe, puedes reintentar durante 24 horas desde que esté listo." />
      <Surface className="p-5">
        <form
          className={`grid items-end gap-4 sm:grid-cols-2 ${isGlobal ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"}`}
          onSubmit={event => {
            event.preventDefault();
            void create({
              reportType: type,
              periodId: periodId || undefined,
              iesId: isGlobal && iesId ? iesId : undefined,
              cohortYear: year ? Number(year) : undefined,
            });
          }}
        >
          <label className="grid min-w-0 gap-2 text-sm">Tipo de reporte
            <select className="input min-w-0" value={type} onChange={event => setType(event.target.value as typeof type)}>
              {Object.entries(reportTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-2 text-sm">Periodo (opcional)
            <select className="input min-w-0" value={periodId} onChange={event => setPeriodId(event.target.value)}>
              <option value="">Todos los periodos</option>
              {periods.map(period => <option key={period.id} value={period.id}>{period.code}</option>)}
            </select>
          </label>
          {isGlobal && (
            <label className="grid min-w-0 gap-2 text-sm">Institución (opcional)
              <select className="input min-w-0" value={iesId} onChange={event => setIesId(event.target.value)}>
                <option value="">Todas las instituciones</option>
                {sortedInstitutions.map(ies => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
              </select>
            </label>
          )}
          <label className="grid min-w-0 gap-2 text-sm">Convocatoria (opcional)
            <select className="input min-w-0" value={year} onChange={e => setYear(e.target.value)}>
              <option value="">Todas</option>
              {cohortYears.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <Button type="submit" className="w-full sm:col-span-2 sm:w-auto xl:col-span-1" disabled={blocked}>Generar reporte</Button>
        </form>
      </Surface>
      <Surface className="grid gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Mis exportaciones</h2>
          <Button variant="secondary" disabled={!!busy} onClick={refresh}>Actualizar</Button>
        </div>
        {error ? <p role="alert">{error}</p> : !result ? <p role="status">Cargando…</p> :
          !result.data.length ? <p>Aún no hay reportes.</p> : result.data.map(report => {
            const status = consumed[report.id] ?? reportStatus(report);
            const periodCode = report.filters.periodId ? periodCodes.get(report.filters.periodId) : undefined;
            const periodMeta = report.filters.periodId
              ? (periodCode ? `Periodo ${periodCode}` : periodsLoaded ? "Periodo no disponible" : "Cargando periodo…")
              : null;
            const iesMeta = report.filters.iesId ? nameOf(report.filters.iesId) : null;
            const details = [
              periodMeta,
              iesMeta,
              formatDateTime(report.createdAt),
              report.filters.cohortYear ? `Convocatoria ${report.filters.cohortYear}` : null,
              report.rowCount !== null ? `${report.rowCount.toLocaleString("es-CO")} filas` : null,
            ].filter(Boolean).join(" · ");
            return <article key={report.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3">
              <div className="grid min-w-0 gap-1 text-sm">
                <h3 className="font-semibold">
                  {reportTypes[report.filters.reportType]}{periodCode ? ` · ${periodCode}` : ""} · {labels[status]}
                </h3>
                <p className="text-muted [overflow-wrap:anywhere]">{details}</p>
                {status === "FAILED" && <p>La generación falló. Si supera las 100.000 filas, limita la convocatoria antes de reintentar.</p>}
                {["DELIVERED", "MISSING", "EXPIRED"].includes(status) && <p>Para descargar otra copia, genera el reporte de nuevo.</p>}
              </div>
              {status === "READY" ? <Button disabled={!!busy} onClick={() => void download(report)}>
                {busy === report.id ? "Descargando…" : "Descargar Excel"}
              </Button> : !active(report) && <Button variant="secondary" disabled={blocked} onClick={() => void create(report.filters)}>Generar de nuevo</Button>}
            </article>;
          })}
        {result && result.meta.totalPages > 1 && <div className="flex items-center justify-between">
          <Button variant="secondary" disabled={!result.meta.hasPrev || !!busy} onClick={() => changePage(page - 1)}>Anterior</Button>
          <span>{page} de {result.meta.totalPages}</span>
          <Button variant="secondary" disabled={!result.meta.hasNext || !!busy} onClick={() => changePage(page + 1)}>Siguiente</Button>
        </div>}
      </Surface>
    </div>
  );
}
