import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { maskUuids } from "~/shared/api/httpClient";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { Calendar, ChevronRight, SlidersHorizontal } from "lucide-react";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { useUsuario } from "~/features/auth/session";
import { ROLE_LABELS } from "~/modules/users/constants/userLabels";
import type { UserRole } from "~/modules/users/schemas/userSchemas";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  SearchField,
  Skeleton,
  StatusDot,
  Surface,
} from "~/shared/ui/primitives";
import { AuditDetail } from "./AuditDetail";
import {
  actionLabels,
  reasonLabel,
  listAuditEntries,
  listSearchableEntries,
  matchesName,
  type AuditAction,
  type AuditEntry,
  type AuditQuery,
} from "./auditService";
import {
  authorKey,
  describeUnnamed,
  entityType,
  nameLookup,
  useAuthorNames,
  useEntityNames,
  type LoadedEntities,
} from "./useEntityNames";

const ACTIONS = Object.keys(actionLabels) as AuditAction[];
const dateFormat = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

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
  return Number.isNaN(d.getTime())
    ? "Fecha no disponible"
    : dateFormat.format(d);
}
function roleLabel(role: string): string {
  return ROLE_LABELS[role as UserRole] ?? role;
}
/** Name stored in the old/new snapshot of the entry; the API sends no entity name of its own. */
function snapshotName(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const snapshot = value as Record<string, unknown>;
  for (const key of ["fullName", "name", "code"]) {
    const name = snapshot[key];
    if (typeof name === "string" && name.trim()) return maskUuids(name.trim());
  }
  // A grading model is recorded as { model, version }.
  return snapshot.model ? snapshotName(snapshot.model) : null;
}
const LOADING_NAME = "Cargando…";
function affectedEntity(
  entry: AuditEntry,
  nameOf: (id?: string | null) => string,
  loadedNames: LoadedEntities,
): string {
  const lookup = nameLookup(entry, nameOf);
  if (lookup) {
    const loaded = loadedNames.get(lookup.key);
    if (loaded === undefined) return LOADING_NAME;
    if (loaded === null) return lookup.fallback;
    return lookup.format?.(loaded.name) ?? loaded.name;
  }
  const name = snapshotName(entry.newValue) ?? snapshotName(entry.oldValue);
  if (name) return name;
  if (entry.entity.toUpperCase() === "IES" && entry.entityId) {
    const iesName = nameOf(entry.entityId);
    if (iesName !== "IES no disponible") return iesName;
  }
  return entry.entity ? describeUnnamed(entry) : "—";
}
/**
 * The API sends only `userId`: the name is known for the signed-in user and for system entries; the
 * administrator also sees every other author, loaded by `useAuthorNames`.
 */
function authorName(
  entry: AuditEntry,
  me: { id: string; nombre: string } | null,
  isAdmin: boolean,
  authors: LoadedEntities,
): string {
  if (entry.userId === "system") return "Sistema";
  if (me && entry.userId === me.id) return me.nombre;
  if (!isAdmin) return "—";
  const loaded = authors.get(authorKey(entry.userId));
  if (loaded === undefined) return LOADING_NAME;
  return loaded?.name ?? "—";
}
function actionTone(
  action: AuditAction,
): "success" | "warning" | "danger" | "info" | "neutral" {
  if (action === "CREATE") return "success";
  if (action === "SOFT_DELETE") return "danger";
  if (action === "STATUS_CHANGE" || action === "PERIOD_REOPEN")
    return "warning";
  if (["REPORT_EXPORT", "EVIDENCE_UPLOAD", "REPORT_DOWNLOAD", "EVIDENCE_DOWNLOAD"].includes(action)) return "info";
  return "neutral";
}

/** Gray pill around the author and the role. */
const PILL =
  "inline-block max-w-full rounded-full bg-primary-soft px-3 py-1 wrap-anywhere";

const SEARCH_DEBOUNCE_MS = 300;

/** One page from the server or, while searching by name, every record the search covers. */
interface Loaded {
  forSearch: boolean;
  data: AuditEntry[];
  total: number;
}

type Draft = {
  action: "" | AuditAction;
  iesId: string;
  entityId: string;
  userId: string;
  studentId: string;
  dateFrom: string;
  dateTo: string;
};
const emptyDraft: Draft = {
  action: "",
  iesId: "",
  entityId: "",
  userId: "",
  studentId: "",
  dateFrom: "",
  dateTo: "",
};

function draftToQuery(d: Draft, page: number, limit: number): AuditQuery {
  return {
    page,
    limit,
    action: d.action || undefined,
    iesId: d.iesId.trim() || undefined,
    entityId: d.entityId.trim() || undefined,
    userId: d.userId.trim() || undefined,
    studentId: d.studentId.trim() || undefined,
    dateFrom: toStartOfDayIso(d.dateFrom),
    dateTo: toEndOfDayIso(d.dateTo),
  };
}

function countActiveFilters(d: Draft): number {
  return [
    d.action,
    d.iesId,
    d.entityId,
    d.userId,
    d.studentId,
    d.dateFrom,
    d.dateTo,
  ].filter((v) => v.trim() !== "").length;
}

export function AuditPage() {
  const me = useUsuario();
  const canView = !!me?.permisos.includes("bitacora:ver");
  const { institutions, nameOf } = useInstitutions(canView);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [applied, setApplied] = useState<Draft>(emptyDraft);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [result, setResult] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<AuditEntry | null>(null);

  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);
  const searching = term !== "";

  // A search is paginated here: changing its text, page or size must not request the records again.
  const queryPage = searching ? 1 : page;
  const queryLimit = searching ? 100 : limit;
  const query = useMemo(
    () => draftToQuery(applied, queryPage, queryLimit),
    [applied, queryPage, queryLimit],
  );
  const activeCount = countActiveFilters(applied);
  // Entering or leaving a search, the previous result does not answer the new question.
  const current = result?.forSearch === searching ? result : null;
  const loadedNames = useEntityNames(current?.data, nameOf);
  const isAdmin = me?.rol === "ADMIN";
  const authorNames = useAuthorNames(current?.data, isAdmin, me?.id);

  const load = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const request: Promise<Loaded> = searching
      ? listSearchableEntries(query, controller.signal).then((found) => ({
          ...found,
          forSearch: true,
        }))
      : listAuditEntries(query, controller.signal).then(({ data, meta }) => ({
          data,
          total: meta.total,
          forSearch: false,
        }));
    request.then(
      (data) => {
        if (controller.signal.aborted) return;
        setResult(data);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "No se pudo cargar la bitácora.",
        );
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [query, searching]);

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

  function clearSearch() {
    setSearch("");
    setTerm("");
    setPage(1);
  }

  if (!canView) {
    return (
      <div className="grid gap-6">
        <PageHeader
          title="Bitácora"
          subtitle="Registro de acciones relevantes del sistema."
        />
        <Surface className="p-0">
          <EmptyState
            icon={<SlidersHorizontal size={24} />}
            title="No tienes acceso a la bitácora"
            description="Esta sección requiere el permiso de consulta de bitácora."
          />
        </Surface>
      </div>
    );
  }

  const names = searching
    ? (current?.data ?? []).map((entry) =>
        affectedEntity(entry, nameOf, loadedNames),
      )
    : [];
  const namesPending = names.includes(LOADING_NAME);
  const matches = searching
    ? (current?.data ?? []).filter(
        (_, index) =>
          names[index] !== LOADING_NAME && matchesName(names[index], term),
      )
    : (current?.data ?? []);
  const total = searching ? matches.length : (current?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const rows = searching
    ? matches.slice((page - 1) * limit, page * limit)
    : matches;
  const busy = loading || namesPending;
  const partialSearch =
    searching && current && current.total > current.data.length;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Bitácora"
        subtitle="Consulta quién hizo qué, cuándo y sobre qué registro. Los filtros se aplican en el servidor."
      />

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <SearchField
          className="min-w-0 flex-1"
          label="Buscar por entidad"
          placeholder="Buscar por entidad"
          value={search}
          onChange={setSearch}
          maxLength={150}
          enterKeyHint="search"
        />
        <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
          <PopoverTrigger
            className={`btn shrink-0 ${activeCount > 0 ? "btn-primary" : "btn-secondary"}`}
          >
            <SlidersHorizontal size={18} aria-hidden />
            Filtros{activeCount > 0 ? " (" + activeCount + ")" : ""}
          </PopoverTrigger>
          <PopoverContent
            side="bottom"
            align="end"
            sideOffset={8}
            aria-label="Filtros"
            className="popover-surface flex max-h-[min(65dvh,540px)] w-[min(420px,calc(100vw-32px))] flex-col gap-0 overflow-hidden p-0!"
          >
            {/* Only the fields scroll; the actions below stay fixed. */}
            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto overscroll-contain p-4">
              <h2 className="text-lg">Filtros</h2>
              <form
                id="audit-filters"
                onSubmit={applyFilters}
                className="grid gap-4"
              >
                <label className="grid min-w-0 gap-1.5">
                  <span className="field-label mb-0">Acción</span>
                  <select
                    className="input"
                    value={draft.action}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        action: e.target.value as Draft["action"],
                      }))
                    }
                  >
                    <option value="">Todas las acciones</option>
                    {ACTIONS.map((action) => (
                      <option key={action} value={action}>
                        {actionLabels[action]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid min-w-0 gap-1.5">
                  <span className="field-label mb-0">Institución</span>
                  <select
                    className="input"
                    value={draft.iesId}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, iesId: e.target.value }))
                    }
                  >
                    <option value="">Todas las instituciones</option>
                    {institutions.map((ies) => (
                      <option key={ies.id} value={ies.id}>
                        {ies.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid min-w-0 gap-1.5">
                  <span className="field-label mb-0">
                    Identificador de entidad
                  </span>
                  <input
                    className="input"
                    value={draft.entityId}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, entityId: e.target.value }))
                    }
                    placeholder="Identificador interno"
                    maxLength={120}
                  />
                  <span className="field-hint">
                    Úsalo solo si conoces el identificador del registro.
                  </span>
                </label>
                <label className="grid min-w-0 gap-1.5">
                  <span className="field-label mb-0">
                    Identificador de usuario
                  </span>
                  <input
                    className="input"
                    value={draft.userId}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, userId: e.target.value }))
                    }
                    placeholder="Identificador interno"
                    maxLength={100}
                  />
                </label>
                <label className="grid min-w-0 gap-1.5">
                  <span className="field-label mb-0">
                    Identificador de beneficiario
                  </span>
                  <input
                    className="input"
                    value={draft.studentId}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, studentId: e.target.value }))
                    }
                    placeholder="Identificador interno"
                    maxLength={100}
                  />
                </label>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="grid min-w-0 gap-1.5">
                    <span className="field-label mb-0">Desde</span>
                    <input
                      className="input"
                      type="date"
                      value={draft.dateFrom}
                      max={draft.dateTo || undefined}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, dateFrom: e.target.value }))
                      }
                    />
                  </label>
                  <label className="grid min-w-0 gap-1.5">
                    <span className="field-label mb-0">Hasta</span>
                    <input
                      className="input"
                      type="date"
                      value={draft.dateTo}
                      min={draft.dateFrom || undefined}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, dateTo: e.target.value }))
                      }
                    />
                  </label>
                </div>
              </form>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 border-t border-line-strong p-4">
              <Button type="button" variant="ghost" onClick={clearFilters}>
                Limpiar
              </Button>
              <Button type="submit" form="audit-filters" className="ml-auto">
                Aplicar filtros
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      <Surface className="@container overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-ink">Registros</p>
            <p role="status" className="text-[13px] text-muted">
              {current
                ? `${total} registro${total === 1 ? "" : "s"}${namesPending ? " · Buscando…" : ""}`
                : searching
                  ? "Buscando…"
                  : "Cargando…"}
            </p>
            {partialSearch && (
              <p className="text-[13px] text-muted">
                La búsqueda cubre los{" "}
                {current.data.length.toLocaleString("es-CO")} registros más
                recientes de {current.total.toLocaleString("es-CO")}. Usa los
                filtros de fecha para buscar en los anteriores.
              </p>
            )}
          </div>
          <label className="flex items-center gap-2 text-[13px] text-muted">
            Filas
            <select
              className="input w-20 px-2.5 py-1.5"
              value={limit}
              disabled={loading}
              onChange={(e) => {
                setPage(1);
                setLimit(Number(e.target.value));
              }}
            >
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        {rows.length === 0 && (searching ? busy : loading && !current) ? (
          <div className="grid gap-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Calendar size={24} />}
            title="No hay registros para mostrar"
            description={
              searching
                ? "Ninguna entidad afectada coincide con la búsqueda."
                : activeCount > 0
                  ? "Prueba con otros filtros o limpia la búsqueda."
                  : "Cuando ocurra una acción relevante, aparecerá aquí."
            }
            action={
              searching || activeCount > 0 ? (
                <Button
                  variant="secondary"
                  onClick={searching ? clearSearch : clearFilters}
                >
                  {searching ? "Limpiar búsqueda" : "Limpiar filtros"}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="grid gap-2 p-3 @min-[740px]:hidden">
              {rows.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelected(entry)}
                  className="flex w-full items-start gap-3 rounded-[16px] border border-line bg-surface px-4 py-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusDot tone={actionTone(entry.action)}>
                        {actionLabels[entry.action]}
                      </StatusDot>
                      <span className="text-[12px] text-faint">
                        {formatDate(entry.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[15px] font-semibold text-ink wrap-anywhere">
                      {affectedEntity(entry, nameOf, loadedNames)}
                    </p>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {entityType(entry, loadedNames)} ·{" "}
                      {roleLabel(entry.userRole)}
                      {entry.iesId
                        ? ` · ${nameOf(entry.iesId)}`
                        : " · Alcance general"}
                    </p>
                    {entry.reason && (
                      <p className="mt-1 line-clamp-2 text-[13px] text-muted">
                        Motivo: {reasonLabel(entry.reason)}
                      </p>
                    )}
                  </div>
                  <ChevronRight
                    size={18}
                    className="mt-1 shrink-0 text-faint"
                    aria-hidden
                  />
                </button>
              ))}
            </div>

            <div className="hidden overflow-x-auto @min-[740px]:block">
              <table className="w-full table-fixed text-left text-sm">
                <thead className="bg-surface-2 text-[13px] font-semibold text-muted">
                  <tr>
                    <th className="w-[16%] px-3 py-3 lg:px-4">Fecha y hora</th>
                    <th className="w-[21%] px-3 py-3 lg:px-4">
                      Entidad afectada
                    </th>
                    <th className="w-[15%] px-3 py-3 lg:px-4">
                      Tipo de entidad
                    </th>
                    <th className="w-[13%] px-3 py-3 lg:px-4">Acción</th>
                    <th className="w-[14%] px-3 py-3 lg:px-4">Autor</th>
                    <th className="w-[16%] px-3 py-3 lg:px-4">Rol</th>
                    <th scope="col" className="w-[5%]">
                      <span className="sr-only">Abrir registro</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((entry) => (
                    <tr
                      key={entry.id}
                      onClick={() => setSelected(entry)}
                      className="group cursor-pointer border-t border-line align-middle text-ink transition-colors hover:bg-surface-2"
                    >
                      <td className="px-3 py-3 text-[13px] text-muted lg:px-4">
                        {formatDate(entry.createdAt)}
                      </td>
                      <td className="px-3 py-3 text-[14px] wrap-anywhere lg:px-4">
                        <button
                          type="button"
                          aria-label={`Abrir registro: ${affectedEntity(entry, nameOf, loadedNames)}, ${actionLabels[entry.action]}, ${formatDate(entry.createdAt)}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(entry);
                          }}
                          className="min-h-10 rounded-[8px] text-left"
                        >
                          {affectedEntity(entry, nameOf, loadedNames)}
                        </button>
                      </td>
                      <td className="px-3 py-3 text-[14px] wrap-anywhere lg:px-4">
                        {entityType(entry, loadedNames)}
                      </td>
                      <td className="px-3 py-3 text-[14px] wrap-anywhere lg:px-4">
                        {actionLabels[entry.action]}
                      </td>
                      <td className="px-3 py-3 text-[14px] lg:px-4">
                        <span className={`${PILL} font-bold`}>
                          {authorName(entry, me, isAdmin, authorNames)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[14px] lg:px-4">
                        <span className={`${PILL} text-muted`}>
                          {roleLabel(entry.userRole)}
                        </span>
                      </td>
                      <td className="pr-3">
                        <ChevronRight
                          size={18}
                          aria-hidden
                          className="text-muted group-hover:text-ink motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-4 text-[14px] sm:px-5">
          <span className="text-muted">
            {current
              ? `Página ${page} de ${totalPages} · ${total} registro${total === 1 ? "" : "s"}`
              : "—"}
          </span>
          <div className="flex w-full justify-end gap-2 sm:ml-auto sm:w-auto">
            <Button
              variant="secondary"
              disabled={loading || page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              disabled={loading || !current || page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </Button>
          </div>
        </div>
      </Surface>

      <AuditDetail
        entry={selected}
        onClose={() => setSelected(null)}
        nameOf={nameOf}
        entityName={
          selected ? affectedEntity(selected, nameOf, loadedNames) : ""
        }
        entityType={selected ? entityType(selected, loadedNames) : ""}
      />
    </div>
  );
}
