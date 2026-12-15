import { useEffect, useState, type FormEvent } from "react";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { ROLE_LABELS } from "~/modules/users/constants/userLabels";
import type { UserRole } from "~/modules/users/schemas/userSchemas";
import { actionLabels, listAuditEntries, type AuditQuery } from "./auditService";

const fields = [["entity", "Entidad", 80]] as const;
const IES_ENTITY = "IES";
const control = "mt-1 w-full rounded-control border border-muted bg-surface px-3 py-2 text-sm text-ink";
const button = "rounded-control border border-line px-3 py-2 text-sm font-medium enabled:hover:bg-primary-soft disabled:opacity-50 motion-safe:transition-colors motion-safe:duration-150 ease-out";
const dateFormat = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

export function AuditPage() {
  const { institutions, nameOf } = useInstitutions();
  const [query, setQuery] = useState<AuditQuery>({ page: 1, limit: 20 });
  const [result, setResult] = useState<Awaited<ReturnType<typeof listAuditEntries>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [from, setFrom] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setFailed(false);
    listAuditEntries(query, controller.signal).then(
      data => {
        if (controller.signal.aborted) return;
        setResult(data);
        setIsLoading(false);
      },
      () => {
        if (controller.signal.aborted) return;
        setFailed(true);
        setIsLoading(false);
      },
    );
    return () => controller.abort();
  }, [query]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next: AuditQuery = { page: 1, limit: query.limit };
    for (const [key] of fields) next[key] = String(form.get(key)).trim();
    next.iesId = String(form.get("iesId") ?? "");
    const action = form.get("action") as AuditQuery["action"];
    if (action) next.action = action;
    const to = form.get("dateTo");
    if (from) next.dateFrom = new Date(from + "T00:00:00-05:00").toISOString();
    if (to) next.dateTo = new Date(to + "T23:59:59.999-05:00").toISOString();
    setQuery(next);
  }

  return (
    <section className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <h1>Bitácora</h1>
      <form onSubmit={apply} className="grid gap-3 rounded-panel border border-line bg-surface p-4 text-sm text-muted sm:grid-cols-2 lg:grid-cols-4">
        <label>Acción<select className={control} name="action">
          <option value="">Todas las acciones</option>
          {Object.entries(actionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Institución<select className={control} name="iesId">
          <option value="">Todas las instituciones</option>
          {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
        </select></label>
        {fields.map(([name, label, max]) => <label key={name}>{label}<input className={control} name={name} maxLength={max} /></label>)}
        <label>Desde<input className={control} type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label>Hasta<input className={control} type="date" name="dateTo" min={from || undefined} /></label>
        <button className={button + " self-end justify-self-start text-ink"}>Aplicar filtros</button>
      </form>
      <div aria-busy={isLoading} className="overflow-hidden rounded-panel border border-line bg-surface">
        {failed && <p role="alert" className="p-6">No se pudo cargar la bitácora. <button className={button} disabled={isLoading} onClick={() => setQuery({ ...query })}>Reintentar</button></p>}
        {/* A failed load shows only the alert above; the status text would contradict it. */}
        {!result ? (!failed && <p role="status" className="p-6 text-muted">Cargando registros…</p>)
          : !result.data.length ? (!failed && <p role="status" className="p-6 text-muted">No se encontraron registros con los filtros actuales.</p>)
          : <div tabIndex={0} role="region" aria-label="Registros de la bitácora" className={`overflow-x-auto focus-visible:-outline-offset-3 motion-safe:transition-opacity motion-safe:duration-150 ease-out ${isLoading ? "opacity-60" : ""}`}>
            <table aria-label="Registros de la bitácora" className="w-full text-left text-sm">
              <thead className="bg-primary-soft/50 text-xs uppercase tracking-wide text-muted">
                <tr>{["Fecha y hora", "Acción", "Rol", "Institución", "Entidad", "Motivo"].map(title => <th key={title} scope="col" className="px-4 py-3">{title}</th>)}</tr>
              </thead>
              <tbody>{result.data.map(entry => (
                <tr key={entry.id} className="border-t border-line align-top text-ink">
                  <td className="whitespace-nowrap px-4 py-3">{dateFormat.format(new Date(entry.createdAt))}</td>
                  <td className="px-4 py-3"><span className="whitespace-nowrap rounded-full bg-primary-soft px-2 py-1 text-xs">{actionLabels[entry.action]}</span></td>
                  <td className="px-4 py-3">{ROLE_LABELS[entry.userRole as UserRole] ?? "—"}</td>
                  <td className="px-4 py-3">{nameOf(entry.iesId)}</td>
                  <td className="px-4 py-3">{entry.entity}{entry.entity === IES_ENTITY && <span className="block text-xs text-muted">{nameOf(entry.entityId)}</span>}</td>
                  <td className="min-w-36 px-4 py-3">{entry.reason ?? "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 text-sm">
          <label>Filas por página <select className="rounded-control border border-muted bg-surface p-1" value={query.limit} disabled={isLoading} onChange={e => setQuery({ ...query, page: 1, limit: Number(e.target.value) })}>
            {[10, 20, 50, 100].map(n => <option key={n}>{n}</option>)}
          </select></label>
          <span className="text-muted sm:ml-auto">{result && `Página ${result.meta.page} de ${Math.max(1, result.meta.totalPages)} · ${result.meta.total} registros`}</span>
          <button className={button} disabled={isLoading || !result?.meta.hasPrev} onClick={() => setQuery({ ...query, page: (result?.meta.page ?? query.page) - 1 })}>Anterior</button>
          <button className={button} disabled={isLoading || !result?.meta.hasNext} onClick={() => setQuery({ ...query, page: (result?.meta.page ?? query.page) + 1 })}>Siguiente</button>
        </div>
      </div>
    </section>
  );
}
