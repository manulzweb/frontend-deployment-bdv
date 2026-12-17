import { maskUuids } from "~/shared/api/httpClient";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Calendar, Eye, FilterX, Search, SlidersHorizontal } from "lucide-react";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { useUsuario } from "~/features/auth/session";
import { ROLE_LABELS } from "~/modules/users/constants/userLabels";
import type { UserRole } from "~/modules/users/schemas/userSchemas";
import { BottomSheet } from "~/shared/ui/Sheet";
import { Button, EmptyState, ErrorState, PageHeader, SearchField, Skeleton, StatusDot, Surface } from "~/shared/ui/primitives";
import { actionLabels, entityLabel, listAuditEntries, type AuditAction, type AuditEntry, type AuditQuery } from "./auditService";

const ACTIONS = Object.keys(actionLabels) as AuditAction[];
const dateFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

function toStartOfDayIso(value: string): string | undefined {
  if (!value) return undefined;
  return new Date(`${value}T00:00:00-05:00`).toISOString();
}
function toEndOfDayIso(value: string): string | undefined {
  if (!value) return undefined;
  return new Date(`${value}T23:59:59.999-05:00`).toISOString();
}
function formatDate(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "Fecha no disponible" : dateFormat.format(d);
}
function roleLabel(role: string): string {
  return ROLE_LABELS[role as UserRole] ?? role;
}
function actionTone(action: AuditAction): "success" | "warning" | "danger" | "info" | "neutral" {
  if (action === "CREATE") return "success";
  if (action === "SOFT_DELETE") return "danger";
  if (action === "STATUS_CHANGE" || action === "PERIOD_REOPEN") return "warning";
  if (action === "REPORT_EXPORT" || action === "EVIDENCE_UPLOAD") return "info";
  return "neutral";
}

type Draft = {
  action: "" | AuditAction;
  iesId: string;
  entity: string;
  entityId: string;
  userId: string;
  studentId: string;
  dateFrom: string;
  dateTo: string;
};
const emptyDraft: Draft = { action: "", iesId: "", entity: "", entityId: "", userId: "", studentId: "", dateFrom: "", dateTo: "" };

function draftToQuery(d: Draft, page: number, limit: number): AuditQuery {
  return {
    page,
    limit,
    action: d.action || undefined,
    iesId: d.iesId.trim() || undefined,
    entity: d.entity.trim() || undefined,
    entityId: d.entityId.trim() || undefined,
    userId: d.userId.trim() || undefined,
    studentId: d.studentId.trim() || undefined,
    dateFrom: toStartOfDayIso(d.dateFrom),
    dateTo: toEndOfDayIso(d.dateTo),
  };
}

function countActiveFilters(d: Draft): number {
  return [d.action, d.iesId, d.entity, d.entityId, d.userId, d.studentId, d.dateFrom, d.dateTo].filter((v) => v.trim() !== "").length;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function looksLikeId(value: string): boolean {
  return UUID_RE.test(value) || /^[a-z0-9]{20,}$/i.test(value);
}
function formatValue(value: unknown, nameOf?: (id?: string | null) => string): string {
  if (value === null || value === undefined) return "Sin valor";
  if (typeof value === "string") {
    if (value === "") return "Vacío";
    if (nameOf && looksLikeId(value)) {
      const name = nameOf(value);
      if (name && name !== "Cargando…" && name !== "IES no disponible") return name;
      return "Identificador registrado";
    }
    if (looksLikeId(value)) return "Identificador registrado";
    return maskUuids(value);
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    const json = JSON.stringify(value, null, 2);
    return maskUuids(json);
  } catch {
    return "Valor no disponible";
  }
}

function diffKeys(oldValue: unknown, newValue: unknown): string[] {
  if (!oldValue || !newValue || typeof oldValue !== "object" || typeof newValue !== "object" || Array.isArray(oldValue) || Array.isArray(newValue)) return [];
  const a = oldValue as Record<string, unknown>;
  const b = newValue as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)]));
  return keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

function humanKey(key: string): string {
  const map: Record<string, string> = {
    name: "Nombre",
    email: "Correo",
    role: "Rol",
    status: "Estado",
    iesId: "Institución",
    studentId: "Beneficiario",
    reason: "Motivo",
    updatedAt: "Actualizado en",
    createdAt: "Creado en",
  };
  return map[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/^\p{L}/u, (c) => c.toUpperCase());
}

export function AuditPage() {
  const me = useUsuario();
  const canView = !!me?.permisos.includes("bitacora:ver");
  const { institutions, nameOf } = useInstitutions(canView);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [applied, setApplied] = useState<Draft>(emptyDraft);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [result, setResult] = useState<Awaited<ReturnType<typeof listAuditEntries>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<AuditEntry | null>(null);

  const query = useMemo(() => draftToQuery(applied, page, limit), [applied, page, limit]);
  const activeCount = countActiveFilters(applied);

  const load = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    listAuditEntries(query, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return;
        setResult(data);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "No se pudo cargar la bitácora.");
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [query]);

  useEffect(() => load(), [load]);

  function applyFilters(event?: FormEvent) {
    event?.preventDefault();
    if (draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo) {
      setError("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }
    setPage(1);
    setApplied(draft);
    setFiltersOpen(false);
  }

  function clearFilters() {
    setDraft(emptyDraft);
    setApplied(emptyDraft);
    setPage(1);
    setError("");
  }

  if (!canView) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Bitácora" subtitle="Registro de acciones relevantes del sistema." />
        <Surface className="p-0"><EmptyState icon={<SlidersHorizontal size={24} />} title="No tienes acceso a la bitácora" description="Esta sección requiere el permiso de consulta de bitácora." /></Surface>
      </div>
    );
  }

  const rows = result?.data ?? [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Bitácora"
        subtitle="Consulta quién hizo qué, cuándo y sobre qué registro. Los filtros se aplican en el servidor."
        actions={
          <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={18} /> Filtros{activeCount ? ` (${activeCount})` : ""}
          </Button>
        }
      />

      {/* On phones the "Filtros" sheet holds every filter; the inline bar is for wide screens. */}
      <Surface className="hidden p-4 sm:p-5 lg:block">
        <form onSubmit={applyFilters} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_220px_auto]">
          <SearchField
            label="Buscar por entidad"
            placeholder="Entidad (ej. Usuario, Institución)…"
            value={draft.entity}
            onChange={(value) => setDraft((d) => ({ ...d, entity: value }))}
          />
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Acción</span>
            <select className="input" value={draft.action} onChange={(e) => setDraft((d) => ({ ...d, action: e.target.value as Draft["action"] }))}>
              <option value="">Todas las acciones</option>
              {ACTIONS.map((action) => <option key={action} value={action}>{actionLabels[action]}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Institución</span>
            <select className="input" value={draft.iesId} onChange={(e) => setDraft((d) => ({ ...d, iesId: e.target.value }))}>
              <option value="">Todas las instituciones</option>
              {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" className="flex-1"><Search size={18} /> Aplicar</Button>
            {activeCount > 0 && <Button type="button" variant="ghost" onClick={clearFilters} aria-label="Limpiar filtros"><FilterX size={18} /></Button>}
          </div>
        </form>
        {activeCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <span>{activeCount} filtro{activeCount === 1 ? "" : "s"} activo{activeCount === 1 ? "" : "s"}.</span>
            <button type="button" className="font-semibold text-secondary underline underline-offset-2" onClick={() => setFiltersOpen(true)}>Ver todos los filtros</button>
          </div>
        )}
      </Surface>

      {error && <ErrorState message={error} onRetry={load} />}

      <Surface className="@container overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-[15px] font-semibold text-ink">Registros</p>
            <p className="text-[13px] text-muted">
              {result ? `${result.meta.total} registro${result.meta.total === 1 ? "" : "s"}` : "Cargando…"}
            </p>
          </div>
          <label className="flex items-center gap-2 text-[13px] text-muted">
            Filas
            <select className="input h-10 w-20 px-2 py-1" value={limit} disabled={loading} onChange={(e) => { setPage(1); setLimit(Number(e.target.value)); }}>
              {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>

        {loading && !result ? (
          <div className="grid gap-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Calendar size={24} />}
            title="No hay registros para mostrar"
            description={activeCount > 0 ? "Prueba con otros filtros o limpia la búsqueda." : "Cuando ocurra una acción relevante, aparecerá aquí."}
            action={activeCount > 0 ? <Button variant="secondary" onClick={clearFilters}>Limpiar filtros</Button> : undefined}
          />
        ) : (
          <>
            <div className="grid gap-2 p-3 @min-[920px]:hidden">
              {rows.map((entry) => (
                <button key={entry.id} type="button" onClick={() => setSelected(entry)} className="flex w-full items-start gap-3 rounded-[16px] border border-line bg-surface px-4 py-3 text-left">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusDot tone={actionTone(entry.action)}>{actionLabels[entry.action]}</StatusDot>
                      <span className="text-[12px] text-faint">{formatDate(entry.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-[15px] font-semibold text-ink">{entityLabel(entry.entity)}</p>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {roleLabel(entry.userRole)}{entry.iesId ? ` · ${nameOf(entry.iesId)}` : " · Alcance general"}
                    </p>
                    {entry.reason && <p className="mt-1 line-clamp-2 text-[13px] text-muted">Motivo: {maskUuids(entry.reason)}</p>}
                  </div>
                  <Eye size={18} className="mt-1 shrink-0 text-faint" aria-hidden />
                </button>
              ))}
            </div>

            <div className="hidden overflow-x-auto @min-[920px]:block">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="bg-surface-2 text-[13px] font-semibold text-muted">
                  <tr>
                    <th className="px-5 py-3">Fecha y hora</th>
                    <th className="px-5 py-3">Acción</th>
                    <th className="px-5 py-3">Rol</th>
                    <th className="px-5 py-3">Institución</th>
                    <th className="px-5 py-3">Entidad</th>
                    <th className="px-5 py-3">Motivo</th>
                    <th className="px-5 py-3 text-right">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((entry) => (
                    <tr key={entry.id} className="border-t border-line align-middle text-ink">
                      <td className="whitespace-nowrap px-5 py-3 text-[14px] text-muted">{formatDate(entry.createdAt)}</td>
                      <td className="px-5 py-3"><StatusDot tone={actionTone(entry.action)}>{actionLabels[entry.action]}</StatusDot></td>
                      <td className="whitespace-nowrap px-5 py-3 text-[14px]">{roleLabel(entry.userRole)}</td>
                      <td className="px-5 py-3 text-[14px]">{entry.iesId ? nameOf(entry.iesId) : "Alcance general"}</td>
                      <td className="px-5 py-3 text-[14px]">
                        <span className="font-medium text-ink">{entityLabel(entry.entity)}</span>
                        {entry.entity === "IES" && entry.entityId && <span className="block text-[12px] text-muted">{nameOf(entry.entityId)}</span>}
                      </td>
                      <td className="max-w-[280px] px-5 py-3 text-[14px] text-muted">{maskUuids(entry.reason ?? "—")}</td>
                      <td className="px-5 py-3 text-right">
                        <button type="button" className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2 text-[13px] font-semibold text-secondary hover:bg-secondary-soft" onClick={() => setSelected(entry)}>
                          <Eye size={16} aria-hidden /> Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 text-[14px]">
          <span className="text-muted">
            {result ? `Página ${result.meta.page} de ${Math.max(1, result.meta.totalPages)} · ${result.meta.total} registros` : "—"}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" disabled={loading || !result?.meta.hasPrev} onClick={() => setPage((p) => Math.max(1, p - 1))}>Anterior</Button>
            <Button variant="secondary" disabled={loading || !result?.meta.hasNext} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
          </div>
        </div>
      </Surface>

      <BottomSheet open={filtersOpen} onOpenChange={setFiltersOpen} title="Filtros de bitácora" description="Todos los filtros disponibles se aplican en el servidor.">
        <form id="audit-filters" onSubmit={applyFilters} className="grid gap-4">
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Acción</span>
            <select className="input" value={draft.action} onChange={(e) => setDraft((d) => ({ ...d, action: e.target.value as Draft["action"] }))}>
              <option value="">Todas las acciones</option>
              {ACTIONS.map((action) => <option key={action} value={action}>{actionLabels[action]}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Institución</span>
            <select className="input" value={draft.iesId} onChange={(e) => setDraft((d) => ({ ...d, iesId: e.target.value }))}>
              <option value="">Todas las instituciones</option>
              {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Entidad</span>
            <input className="input" value={draft.entity} onChange={(e) => setDraft((d) => ({ ...d, entity: e.target.value }))} placeholder="Ej. Usuario, Institución" maxLength={80} />
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Identificador de entidad</span>
            <input className="input" value={draft.entityId} onChange={(e) => setDraft((d) => ({ ...d, entityId: e.target.value }))} placeholder="Identificador interno" maxLength={120} />
            <span className="field-hint">Úsalo solo si conoces el identificador del registro.</span>
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Identificador de usuario</span>
            <input className="input" value={draft.userId} onChange={(e) => setDraft((d) => ({ ...d, userId: e.target.value }))} placeholder="Identificador interno" maxLength={100} />
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Identificador de beneficiario</span>
            <input className="input" value={draft.studentId} onChange={(e) => setDraft((d) => ({ ...d, studentId: e.target.value }))} placeholder="Identificador interno" maxLength={100} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Desde</span>
              <input className="input" type="date" value={draft.dateFrom} max={draft.dateTo || undefined} onChange={(e) => setDraft((d) => ({ ...d, dateFrom: e.target.value }))} />
            </label>
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Hasta</span>
              <input className="input" type="date" value={draft.dateTo} min={draft.dateFrom || undefined} onChange={(e) => setDraft((d) => ({ ...d, dateTo: e.target.value }))} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={clearFilters}>Limpiar</Button>
            <Button type="submit" className="ml-auto">Aplicar filtros</Button>
          </div>
        </form>
      </BottomSheet>

      <AuditDetail entry={selected} onClose={() => setSelected(null)} nameOf={nameOf} />
    </div>
  );
}

function AuditDetail({ entry, onClose, nameOf }: { entry: AuditEntry | null; onClose: () => void; nameOf: (id?: string | null) => string }) {
  const keys = entry ? diffKeys(entry.oldValue, entry.newValue) : [];
  const oldObj = entry?.oldValue && typeof entry.oldValue === "object" && !Array.isArray(entry.oldValue) ? (entry.oldValue as Record<string, unknown>) : null;
  const newObj = entry?.newValue && typeof entry.newValue === "object" && !Array.isArray(entry.newValue) ? (entry.newValue as Record<string, unknown>) : null;
  const showDiff = keys.length > 0 && oldObj && newObj;
  const resolveValue = (key: string, value: unknown) => {
    if (key === "iesId" && typeof value === "string") return nameOf(value);
    return formatValue(value, nameOf);
  };

  return (
    <BottomSheet open={!!entry} onOpenChange={(open) => { if (!open) onClose(); }} title="Detalle del registro" description={entry ? formatDate(entry.createdAt) : undefined}>
      {entry && (
        <div className="grid gap-4">
          <div className="grid gap-3 rounded-[18px] bg-surface-2 p-4 text-[14px]">
            <DetailRow label="Acción" value={actionLabels[entry.action]} />
            <DetailRow label="Rol" value={roleLabel(entry.userRole)} />
            <DetailRow label="Institución" value={entry.iesId ? nameOf(entry.iesId) : "Alcance general"} />
            <DetailRow label="Entidad" value={entityLabel(entry.entity)} />
            {entry.entity === "IES" && entry.entityId && <DetailRow label="Institución afectada" value={nameOf(entry.entityId)} />}
            <DetailRow label="Motivo" value={maskUuids(entry.reason ?? "Sin motivo registrado")} />
            <DetailRow label="Origen" value={entry.sourceIp ?? "No disponible"} />
          </div>

          {showDiff ? (
            <div className="grid gap-2">
              <p className="text-[14px] font-semibold text-ink">Cambios realizados</p>
              <div className="overflow-hidden rounded-[16px] border border-line">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-surface-2 text-muted">
                    <tr><th className="px-3 py-2 font-semibold">Campo</th><th className="px-3 py-2 font-semibold">Antes</th><th className="px-3 py-2 font-semibold">Después</th></tr>
                  </thead>
                  <tbody>
                    {keys.map((key) => (
                      <tr key={key} className="border-t border-line align-top">
                        <td className="px-3 py-2 font-medium text-ink">{maskUuids(humanKey(key))}</td>
                        <td className="px-3 py-2 whitespace-pre-wrap break-words text-muted">{resolveValue(key, oldObj[key])}</td>
                        <td className="px-3 py-2 whitespace-pre-wrap break-words text-ink">{resolveValue(key, newObj[key])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (entry.oldValue !== null || entry.newValue !== null) ? (
            <div className="grid gap-3">
              <ValueBlock label="Valor anterior" value={entry.oldValue} nameOf={nameOf} />
              <ValueBlock label="Valor nuevo" value={entry.newValue} nameOf={nameOf} />
            </div>
          ) : (
            <p className="text-[14px] text-muted">Este registro no incluye valores anteriores ni nuevos.</p>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="text-right font-medium text-ink break-words">{value}</span>
    </div>
  );
}

function ValueBlock({ label, value, nameOf }: { label: string; value: unknown; nameOf: (id?: string | null) => string }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-[13px] font-semibold text-muted">{label}</p>
      <pre className="max-h-56 overflow-auto rounded-[14px] border border-line bg-surface-2 p-3 text-[12px] whitespace-pre-wrap break-words text-ink">{formatValue(value, nameOf)}</pre>
    </div>
  );
}
