import { useRemembered } from "~/shared/useRemembered";
import { lazy, Suspense, useCallback, useState } from "react";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { loadInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { Button, EmptyState } from "~/shared/ui/primitives";
import { sanitizeApiMessage } from "~/shared/api/httpClient";
import { periodService } from "../services/periodService";
import type { AcademicPeriod } from "../types/period.types";
import { formatDisplayDate as date, toDateInputValue as day } from "../utils/date";
import { getIesRowActions, type IesRow } from "../utils/iesRows";
import type { Action } from "./PeriodAction";
import { Pager, PeriodData } from "./PeriodData";

const PeriodAction = lazy(() => import("./PeriodAction").then(m => ({ default: m.PeriodAction })));

const badges: StatusBadgeMap<"pending" | "closed" | "open" | "scheduled"> = {
  pending: { label: "Cierre pendiente", variant: "warning" },
  closed: { label: "Cerrado", variant: "neutral" },
  open: { label: "Abierto", variant: "success" },
  scheduled: { label: "Programado", variant: "neutral" },
};

export function PeriodInstitutions({ period, pending, changed }: {
  period: AcademicPeriod; pending: boolean; changed: () => void;
}) {
  const user = useUsuario();
  const own = user?.alcance.tipo === "IES" ? user.alcance.iesId : "";
  const canConfigureIes = tienePermiso(user, "ies:configurar");
  const canApproveClosure = tienePermiso(user, "periodo:cierre:aprobar");
  const canRequestClosure = tienePermiso(user, "periodo:cierre:solicitar");
  const canManageAllIes = canConfigureIes || canApproveClosure;
  const [selected, setSelected] = useRemembered(`period-ies:${period.id}/selected`, "");
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action>();
  const id = pending ? "" : own || selected;
  const load = useCallback(async (signal: AbortSignal) => {
    const institutions = await loadInstitutions().catch(() => []);
    if (own) {
      const ownName = sanitizeApiMessage(institutions.find(i => i.id === own)?.name ?? "") || "Mi institución";
      const config = await periodService.getIesConfig(period.id, own, signal);
      const visible = !pending || Boolean(config?.closureRequestedAt && !config.closed);
      return { catalog: [], rows: visible ? [{ iesId: own, name: ownName, config }] : [], meta: null };
    }
    if (!canManageAllIes) return { catalog: [], rows: [], meta: null };
    const catalog = institutions.map(i => ({ id: i.id, name: sanitizeApiMessage(i.name) }));
    const institution = catalog.find(i => i.id === id);
    if (id) {
      const config = institution ? await periodService.getIesConfig(period.id, id, signal) : null;
      return { catalog, rows: institution ? [{ iesId: id, name: institution.name, config }] : [], meta: null };
    }
    const result = await periodService.getIesConfigs(period.id, { page, limit: 10, pendingClosure: pending }, signal);
    const rows = result.data.map(config => ({
      iesId: config.iesId, config, name: catalog.find(i => i.id === config.iesId)?.name ?? "",
    }));
    return { catalog, rows, meta: result.meta };
  }, [own, canManageAllIes, id, page, pending, period.id]);

  function cells(row: IesRow) {
    const { config: c, name } = row;
    const rights = getIesRowActions(period, c);
    const closed = c?.closed || period.status === "CLOSED";
    const status = closed ? "closed" : rights.canApprove ? "pending" : period.status === "OPEN" ? "open" : "scheduled";
    const deadline = [day(c?.extendedDeadline), day(period.gradeDeadline)].sort()[1];
    return [
      <div key="name" className="grid min-w-0 justify-items-start gap-1 break-words">
        <strong>{name || "IES no disponible"}</strong>
        <StatusBadge status={status} options={badges} />
      </div>,
      <div key="info" className="tnum grid gap-1 break-words text-sm text-muted">
        <span>Notas hasta el {date(deadline)}</span>
        {c?.extensionReason && <span>Ampliación · {sanitizeApiMessage(c.extensionReason)}</span>}
        {c?.closureRequestedAt && <span>Solicitud del {date(c.closureRequestedAt)} {sanitizeApiMessage(c.closureRequestReason ?? "")}</span>}
        {c?.closedAt && <span>Cierre del {date(c.closedAt)} {sanitizeApiMessage(c.closingReason ?? "")}</span>}
      </div>,
      <div key="actions" className="flex flex-wrap gap-2 lg:justify-end">
        {name && <>
          {own && rights.canRequest && canRequestClosure &&
            <Button onClick={() => setAction({ type: "request", row })}>Solicitar cierre</Button>}
          {canApproveClosure && rights.canApprove && <Button onClick={() => setAction({ type: "approve", row })}>Aprobar</Button>}
          {canApproveClosure && rights.canReject && <Button variant="secondary" onClick={() => setAction({ type: "reject", row })}>Rechazar</Button>}
          {!pending && canConfigureIes && !closed &&
            <Button variant="secondary" onClick={() => setAction({ type: "extend", row })}>Ampliar plazo</Button>}
        </>}
      </div>,
    ];
  }

  return <PeriodData load={load}>{({ catalog, rows, meta }, refresh) =>
    <div className="grid min-w-0 gap-4">
      {!pending && canManageAllIes && <label className="grid gap-1">
        <span className="field-label mb-0">Consultar o ampliar el plazo de una institución</span>
        <select className="input min-w-0" value={selected} onChange={event => { setSelected(event.target.value); setPage(1); }}>
          <option value="">IES con cambios o solicitudes</option>
          {catalog.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
        <span className="field-hint">Las demás instituciones usan el calendario del periodo.</span>
      </label>}
      {!rows.length ? <EmptyState title={pending ? "Sin solicitudes pendientes en este periodo" :
        id ? "Institución no disponible" : "Sin cambios por institución"} /> : <>
        <ul className="list-group lg:hidden">{rows.map(row =>
          <li key={row.iesId} className="grid gap-3 p-4">{cells(row)}</li>)}</ul>
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full table-fixed text-left [&_th]:px-3 [&_th]:py-3 [&_td]:px-3 [&_td]:py-4 [&_td]:align-top lg:[&_tr>:first-child]:pl-8">
            <thead className="text-sm text-muted">
              <tr>
                <th scope="col" className="w-[28%]">Institución</th>
                <th scope="col" className="w-[42%]">Plazos y motivos</th>
                <th scope="col" className="w-[30%] text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>{rows.map(row => <tr key={row.iesId} className="border-t border-line">
              {cells(row).map(cell => <td key={cell.key}>{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </>}
      {meta && <Pager meta={meta} onChange={setPage} />}
      {action && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
        <PeriodAction period={period} action={action} cancel={() => setAction(undefined)}
          saved={() => {
            setAction(undefined);
            if (pending && rows.length === 1 && page > 1) setPage(page - 1);
            else refresh();
            changed();
          }} />
      </Suspense>}
    </div>}
  </PeriodData>;
}
