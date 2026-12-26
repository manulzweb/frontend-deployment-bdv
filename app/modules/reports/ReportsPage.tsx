import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useUsuario } from "~/features/auth/session";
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
  if (!user?.permisos.includes("exportar")) return <p>No tienes permiso para exportar reportes.</p>;
  return <Exports key={user.id} />;
}

function Exports() {
  const [type, setType] = useState<ReportFilters["reportType"]>("COMPLIANCE");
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
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = `${report.filters.reportType.toLowerCase()}-${report.createdAt.slice(0, 10)}.xlsx`;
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
        <form className="flex flex-wrap items-end gap-4" onSubmit={event => {
          event.preventDefault();
          void create({ reportType: type, cohortYear: year ? Number(year) : undefined });
        }}>
          <label className="grid grow gap-2 text-sm">Tipo de reporte
            <select className="input" value={type} onChange={event => setType(event.target.value as typeof type)}>
              {Object.entries(reportTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm">Convocatoria (opcional)
            <select className="input" value={year} onChange={e => setYear(e.target.value)}>
              <option value="">Todas</option>
              {cohortYears.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <Button type="submit" disabled={blocked}>Generar reporte</Button>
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
            return <article key={report.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3">
              <div className="grid gap-1 text-sm">
                <h3 className="font-semibold">{reportTypes[report.filters.reportType]} · {labels[status]}</h3>
                <p className="text-muted">{formatDateTime(report.createdAt)}
                  {report.filters.cohortYear && ` · Convocatoria ${report.filters.cohortYear}`}
                  {report.rowCount !== null && ` · ${report.rowCount.toLocaleString("es-CO")} filas`}</p>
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
