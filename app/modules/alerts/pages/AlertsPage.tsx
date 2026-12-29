import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { BellRing, CheckCircle2, Eye, RefreshCw, RotateCcw } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router";
import { toast } from "sonner";
import { esSupervisor, puedeNavegar, tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { Pager } from "~/modules/periods/components/PeriodData";
import { errorText } from "~/modules/students/utils/errors";
import { formatCalendarDate, formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  SegmentedControl,
  Skeleton,
  Surface,
} from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { notifyDataChanged } from "~/shell/data";
import { AlertDetailDrawer } from "../components/AlertDetailDrawer";
import {
  ACTION_STATUS_BADGES,
  ALERT_STATUS_BADGES,
  OVERDUE_BADGES,
  formatAlertType,
  type AlertActionItem,
  type AlertItem,
  type FollowUpStatus,
} from "../schemas/alertSchemas";
import { alertService } from "../services/alertService";
import { alertText } from "../utils/alertText";

type AlertsTab = "alerts" | "actions";
type AlertStatusFilter = "OPEN" | "CLOSED" | "ALL";
type OverdueFilter = "ALL" | "OVERDUE" | "ON_TIME";

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export function AlertsPage() {
  const usuario = useUsuario();
  const canView = tienePermiso(usuario, "estudiantes:consultar") && usuario?.rol !== "ESTUDIANTE";
  const canManage = tienePermiso(usuario, "estudiantes:gestionar") && !esSupervisor(usuario);
  const isGlobal = usuario?.alcance.tipo === "GLOBAL";

  const { institutions, nameOf: institutionName } = useInstitutions(canView && isGlobal);

  const [tab, setTab] = useState<AlertsTab>("alerts");
  const [revision, setRevision] = useState(0);
  const [selectedAlert, setSelectedAlert] = useState<AlertItem | null>(null);

  // Coming from "Autorreportes": the alert of a student who did not submit (`missingAlertPath`).
  const [query, setQuery] = useSearchParams();
  const { state } = useLocation() as { state: { missing?: { name: string; windows: string } } | null };
  const studentId = query.get("estudiante") ?? "";
  const studentIes = query.get("ies") ?? "";
  const [lookup, setLookup] = useState<"idle" | "loading" | "none" | "error">("idle");
  const [lookupAttempt, setLookupAttempt] = useState(0);

  useEffect(() => {
    if (!canView || !studentId) {
      setLookup("idle");
      return;
    }
    let active = true;
    setLookup("loading");
    alertService.missingSelfReportAlert(studentId, studentIes).then(
      (found) => {
        if (!active) return;
        setSelectedAlert(found);
        setLookup(found ? "idle" : "none");
      },
      () => { if (active) setLookup("error"); },
    );
    return () => { active = false; };
  }, [canView, studentId, studentIes, lookupAttempt]);

  /** Leaves the plain page, so reloading it does not open the student again. */
  const clearStudent = () => { if (studentId) setQuery({}, { replace: true }); };

  const refreshAll = useCallback(() => {
    setRevision((value) => value + 1);
  }, []);

  if (!canView) {
    return (
      <div className="grid gap-5">
        <PageHeader title="Alertas" subtitle="Seguimiento de alertas tempranas y compromisos." />
        <Surface className="p-6">
          <EmptyState
            title="Sin acceso a esta sección"
            description="Tu rol no tiene permisos para consultar alertas de seguimiento."
          />
        </Surface>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Programa"
        title="Alertas y acciones de seguimiento"
        subtitle={
          canManage
            ? "Gestiona las alertas tempranas, asigna compromisos con fecha límite y documenta su cierre."
            : "Consulta la bandeja de alertas tempranas, su historial y el avance de las acciones registradas."
        }
        actions={
          <Button variant="secondary" onClick={refreshAll}>
            <RefreshCw size={15} aria-hidden />
            Actualizar
          </Button>
        }
      />

      {lookup === "loading" && <p role="status" className="text-sm text-muted">Buscando la alerta del estudiante…</p>}
      {lookup === "error" && (
        <ErrorState message="No se pudo buscar la alerta del estudiante." onRetry={() => setLookupAttempt((value) => value + 1)} />
      )}
      {lookup === "none" && (
        <Surface role="status" className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
            <p className="font-semibold text-ink">
              {state?.missing?.name ?? "Este estudiante"} no tiene una alerta abierta por su autorreporte
            </p>
            <p className="mt-0.5 text-muted">
              {state?.missing && `Sin enviar: ${state.missing.windows}. `}La alerta se crea sola después de que vence el plazo.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {puedeNavegar(usuario, "/beneficiarios") && (
              <Link to={`/beneficiarios?ver=${encodeURIComponent(studentId)}`} className="btn btn-secondary">Ver ficha del estudiante</Link>
            )}
            <Button variant="ghost" onClick={clearStudent}>Ver todas las alertas</Button>
          </div>
        </Surface>
      )}

      <div className="max-w-md">
        <SegmentedControl
          label="Vistas de alertas"
          value={tab}
          onChange={setTab}
          options={[
            { value: "alerts", label: "Bandeja de alertas" },
            { value: "actions", label: "Tablero de acciones" },
          ]}
        />
      </div>

      {tab === "alerts" ? (
        <AlertsTrayView
          isGlobal={isGlobal}
          institutions={institutions}
          revision={revision}
          onSelectAlert={setSelectedAlert}
        />
      ) : (
        <AlertActionsBoardView
          isGlobal={isGlobal}
          canManage={canManage}
          institutions={institutions}
          institutionName={institutionName}
          revision={revision}
          onRefresh={refreshAll}
          onSelectAlert={setSelectedAlert}
        />
      )}

      <AlertDetailDrawer
        isOpen={Boolean(selectedAlert)}
        alert={selectedAlert}
        onClose={() => { setSelectedAlert(null); clearStudent(); }}
        onChanged={(updated) => {
          if (updated) setSelectedAlert(updated);
          refreshAll();
        }}
      />
    </div>
  );
}

function AlertsTrayView({
  isGlobal,
  institutions,
  revision,
  onSelectAlert,
}: {
  isGlobal: boolean;
  institutions: ReadonlyArray<{ id: string; name: string }>;
  revision: number;
  onSelectAlert: (alert: AlertItem) => void;
}) {
  const statusSelectId = useId();
  const iesSelectId = useId();

  const [statusFilter, setStatusFilter] = useState<AlertStatusFilter>("OPEN");
  const [iesId, setIesId] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AlertItem[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [institutions],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const iesFilter = isGlobal && iesId ? iesId : undefined;

    const loadPromise =
      statusFilter === "ALL"
        ? Promise.all([
            alertService.listAlerts(
              { page, limit: 10, status: "OPEN", iesId: iesFilter },
              controller.signal,
            ),
            alertService.listAlerts(
              { page, limit: 10, status: "CLOSED", iesId: iesFilter },
              controller.signal,
            ),
          ]).then(([openRes, closedRes]) => ({
            data: [...openRes.data, ...closedRes.data].sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            ),
            meta: {
              page,
              limit: 20,
              total: openRes.meta.total + closedRes.meta.total,
              totalPages: Math.max(openRes.meta.totalPages, closedRes.meta.totalPages, 1),
              hasNext: openRes.meta.hasNext || closedRes.meta.hasNext,
              hasPrev: page > 1,
            },
          }))
        : alertService.listAlerts(
            { page, limit: 20, status: statusFilter, iesId: iesFilter },
            controller.signal,
          );

    loadPromise.then(
      (result) => {
        if (controller.signal.aborted) return;
        setItems(result.data);
        setMeta(result.meta);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(cause, "No se pudieron cargar las alertas."));
        setLoading(false);
      },
    );

    return () => controller.abort();
  }, [statusFilter, iesId, isGlobal, page, revision, attempt]);

  return (
    <div className="grid gap-4">
      <Surface className="grid gap-3 p-4 sm:p-5">
        <div className={`grid gap-3 ${isGlobal ? "sm:grid-cols-2" : "sm:max-w-xs"}`}>
          <div className="grid gap-1">
            <label htmlFor={statusSelectId} className="field-label mb-0">
              Estado
            </label>
            <select
              id={statusSelectId}
              className="input"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as AlertStatusFilter);
                setPage(1);
              }}
            >
              <option value="OPEN">Abiertas</option>
              <option value="CLOSED">Cerradas</option>
              <option value="ALL">Todas</option>
            </select>
          </div>

          {isGlobal && (
            <div className="grid gap-1">
              <label htmlFor={iesSelectId} className="field-label mb-0">
                Institución (IES)
              </label>
              <select
                id={iesSelectId}
                className="input"
                value={iesId}
                onChange={(event) => {
                  setIesId(event.target.value);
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
        </div>
        {!loading && meta && (
          <p className="tnum text-xs text-muted">
            {meta.total} {meta.total === 1 ? "alerta encontrada" : "alertas encontradas"}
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
            icon={<BellRing size={22} aria-hidden />}
            title="Sin alertas para mostrar"
            description="No hay alertas registradas con los filtros seleccionados."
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
                      {item.studentName}
                    </p>
                    <p className="text-xs text-muted [overflow-wrap:anywhere]">{item.iesName}</p>
                    <p className="mt-1 text-xs font-medium text-ink">
                      {formatAlertType(item.alertType)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">
                      {alertText(item.reason)}
                    </p>
                    <p className="tnum mt-1 text-xs text-muted">
                      Abierta: {formatDateTime(item.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={item.status} options={ALERT_STATUS_BADGES} />
                </div>
                <Button variant="secondary" className="w-full" onClick={() => onSelectAlert(item)}>
                  <Eye size={16} aria-hidden />
                  Ver detalle
                </Button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] text-left text-sm">
              <caption className="sr-only">Bandeja de alertas tempranas</caption>
              <thead className="bg-surface-2 text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-3 font-semibold">Estudiante / IES</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Tipo / Motivo</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Apertura</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-surface-2">
                    <th scope="row" className="px-4 py-3 font-semibold text-ink [overflow-wrap:anywhere]">
                      {item.studentName}
                      <span className="mt-0.5 block text-xs font-normal text-muted">
                        {item.iesName}
                      </span>
                    </th>
                    <td className="px-4 py-3 [overflow-wrap:anywhere]">
                      <span className="block text-xs font-semibold text-secondary">
                        {formatAlertType(item.alertType)}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink">{alertText(item.reason)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} options={ALERT_STATUS_BADGES} />
                    </td>
                    <td className="tnum px-4 py-3 text-xs text-muted whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" onClick={() => onSelectAlert(item)}>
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
    </div>
  );
}

function AlertActionsBoardView({
  isGlobal,
  canManage,
  institutions,
  institutionName,
  revision,
  onRefresh,
  onSelectAlert,
}: {
  isGlobal: boolean;
  canManage: boolean;
  institutions: ReadonlyArray<{ id: string; name: string }>;
  institutionName: (iesId: string) => string;
  revision: number;
  onRefresh: () => void;
  onSelectAlert: (alert: AlertItem) => void;
}) {
  const overdueSelectId = useId();
  const statusSelectId = useId();
  const iesSelectId = useId();
  const submitOnce = useSingleSubmission();

  const [overdueFilter, setOverdueFilter] = useState<OverdueFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<FollowUpStatus>("OPEN");
  const [iesId, setIesId] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AlertActionItem[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [institutions],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    alertService
      .listAllAlertActions(
        {
          page,
          limit: 20,
          status: statusFilter,
          overdue: overdueFilter === "OVERDUE" ? "true" : "false",
          iesId: isGlobal && iesId ? iesId : undefined,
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
          setError(errorText(cause, "No se pudo cargar el tablero de acciones."));
          setLoading(false);
        },
      );
    return () => controller.abort();
  }, [overdueFilter, statusFilter, iesId, isGlobal, page, revision, attempt]);

  const visibleItems = useMemo(
    () => (overdueFilter === "ON_TIME" ? items.filter((item) => !item.overdue) : items),
    [items, overdueFilter],
  );

  async function handleToggleStatus(action: AlertActionItem) {
    const nextStatus: FollowUpStatus = action.status === "OPEN" ? "CLOSED" : "OPEN";
    await submitOnce(async () => {
      setTogglingId(action.id);
      try {
        await alertService.updateAlertAction(action.alertId, action.id, { status: nextStatus });
        notifyDataChanged();
        onRefresh();
        toast.success(nextStatus === "CLOSED" ? "Acción completada." : "Acción reabierta.");
      } catch (cause) {
        toast.error(errorText(cause, "No se pudo actualizar el estado de la acción."));
      } finally {
        setTogglingId(null);
      }
    });
  }

  function openAlertForAction(action: AlertActionItem) {
    onSelectAlert({
      id: action.alertId,
      iesId: action.iesId,
      iesName: institutionName(action.iesId) || "Institución",
      beneficiaryId: action.beneficiaryId,
      studentName: action.studentName,
      alertType: action.alertType,
      reason: `Seguimiento desde acción: ${alertText(action.description)}`,
      status: "OPEN",
      createdAt: action.createdAt,
      closedAt: null,
      closingReason: null,
    });
  }

  return (
    <div className="grid gap-4">
      <Surface className="grid gap-3 p-4 sm:p-5">
        <div className={`grid gap-3 ${isGlobal ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <div className="grid gap-1">
            <label htmlFor={overdueSelectId} className="field-label mb-0">
              Vencimiento
            </label>
            <select
              id={overdueSelectId}
              className="input"
              value={overdueFilter}
              onChange={(event) => {
                setOverdueFilter(event.target.value as OverdueFilter);
                setPage(1);
              }}
            >
              <option value="ALL">Todas</option>
              <option value="OVERDUE">Solo vencidas</option>
              <option value="ON_TIME">Al día</option>
            </select>
          </div>

          <div className="grid gap-1">
            <label htmlFor={statusSelectId} className="field-label mb-0">
              Estado de la acción
            </label>
            <select
              id={statusSelectId}
              className="input"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as FollowUpStatus);
                setPage(1);
              }}
            >
              <option value="OPEN">Pendientes</option>
              <option value="CLOSED">Completadas</option>
            </select>
          </div>

          {isGlobal && (
            <div className="grid gap-1">
              <label htmlFor={iesSelectId} className="field-label mb-0">
                Institución (IES)
              </label>
              <select
                id={iesSelectId}
                className="input"
                value={iesId}
                onChange={(event) => {
                  setIesId(event.target.value);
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
        </div>
        {!loading && meta && (
          <p className="tnum text-xs text-muted">
            {overdueFilter === "ON_TIME" ? visibleItems.length : meta.total}{" "}
            {(overdueFilter === "ON_TIME" ? visibleItems.length : meta.total) === 1
              ? "acción encontrada"
              : "acciones encontradas"}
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
      ) : visibleItems.length === 0 ? (
        <Surface className="p-6">
          <EmptyState
            icon={<CheckCircle2 size={22} aria-hidden />}
            title="Sin acciones para mostrar"
            description="No hay acciones de seguimiento con los filtros seleccionados."
          />
        </Surface>
      ) : (
        <Surface className="overflow-hidden p-0">
          <ul className="list-group rounded-none shadow-none md:hidden">
            {visibleItems.map((action) => (
              <li key={action.id} className="list-row flex-col items-stretch gap-2.5 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                      {alertText(action.description)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {action.studentName} · {formatAlertType(action.alertType)}
                    </p>
                    <p className="tnum mt-1 text-xs text-muted">
                      {action.dueDate
                        ? `Límite: ${formatCalendarDate(action.dueDate)}`
                        : "Sin fecha límite"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={action.status} options={ACTION_STATUS_BADGES} />
                    {action.overdue && action.status === "OPEN" && (
                      <StatusBadge status="OVERDUE" options={OVERDUE_BADGES} />
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    onClick={() => openAlertForAction(action)}
                  >
                    <Eye size={15} aria-hidden />
                    Ver alerta
                  </Button>
                  {canManage && (
                    <Button
                      variant={action.status === "OPEN" ? "primary" : "secondary"}
                      className="flex-1"
                      disabled={togglingId === action.id}
                      onClick={() => void handleToggleStatus(action)}
                    >
                      {action.status === "OPEN" ? (
                        <>
                          <CheckCircle2 size={15} aria-hidden />
                          Completar
                        </>
                      ) : (
                        <>
                          <RotateCcw size={15} aria-hidden />
                          Reabrir
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] text-left text-sm">
              <caption className="sr-only">Tablero de acciones de seguimiento</caption>
              <thead className="bg-surface-2 text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-3 font-semibold">Acción</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Estudiante / Alerta</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Fecha límite</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleItems.map((action) => (
                  <tr key={action.id} className="align-top hover:bg-surface-2">
                    <th scope="row" className="px-4 py-3 font-medium text-ink [overflow-wrap:anywhere]">
                      {alertText(action.description)}
                    </th>
                    <td className="px-4 py-3 text-xs [overflow-wrap:anywhere]">
                      <span className="block font-semibold text-ink">{action.studentName}</span>
                      <span className="block text-muted">{formatAlertType(action.alertType)}</span>
                    </td>
                    <td className="tnum px-4 py-3 text-xs text-muted whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{action.dueDate ? formatCalendarDate(action.dueDate) : "Sin fecha"}</span>
                        {action.overdue && action.status === "OPEN" && (
                          <StatusBadge status="OVERDUE" options={OVERDUE_BADGES} />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={action.status} options={ACTION_STATUS_BADGES} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button variant="ghost" onClick={() => openAlertForAction(action)}>
                          <Eye size={15} aria-hidden />
                          Ver alerta
                        </Button>
                        {canManage && (
                          <Button
                            variant="secondary"
                            disabled={togglingId === action.id}
                            onClick={() => void handleToggleStatus(action)}
                          >
                            {action.status === "OPEN" ? (
                              <>
                                <CheckCircle2 size={15} aria-hidden />
                                Completar
                              </>
                            ) : (
                              <>
                                <RotateCcw size={15} aria-hidden />
                                Reabrir
                              </>
                            )}
                          </Button>
                        )}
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
    </div>
  );
}
