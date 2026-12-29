import { useRemembered } from "~/shared/useRemembered";
import { lazy, Suspense, useState } from "react";
import { Link, useLocation } from "react-router";
import { BookOpen, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { useUsuario } from "~/features/auth/session";
import { ApiError } from "~/shared/api/httpClient";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, PageHeader, Surface } from "~/shared/ui/primitives";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { INSTITUTION_STATUSES, INSTITUTION_STATUS_BADGES } from "../constants/institutionStatus";
import { requestError } from "../hooks/useDirectory";
import { invalidateInstitutions } from "../hooks/useInstitutions";
import { institutionService } from "../services/institutionService";
import type { Institution } from "../types/institution.types";

const InstitutionFormModal = lazy(() => import("./InstitutionFormModal").then(m => ({ default: m.InstitutionFormModal })));

export function InstitutionDetail({ ies, refresh }: { ies: Institution; refresh: (updated: Institution) => void }) {
  const user = useUsuario();
  const { state } = useLocation();
  const canWrite = user?.permisos.includes("ies:configurar");
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState(false);
  const contact = ies.contactInfo;
  const fields = [
    ["Contacto", contact.contactName], ["Correo electrónico", contact.email],
    ["Teléfono", contact.phone], ["Dirección", contact.address], ["Sitio web", contact.website],
  ].filter(([, value]) => value);
  return <div className="min-w-0 wrap-anywhere">
    {user?.alcance.tipo === "GLOBAL" && <Link className="inline-flex min-h-11 items-center gap-1 text-muted hover:text-ink"
      to={{ pathname: "/instituciones", search: state?.directorySearch ?? "" }}>
      <ChevronLeft size={18} />Instituciones
    </Link>}
    <PageHeader title={ies.name} subtitle={<span className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="tnum">NIT {ies.taxId}</span>
      <StatusBadge status={ies.status} options={INSTITUTION_STATUS_BADGES} />
    </span>} />
    <Surface className="p-4 sm:p-5">
      {fields.length ? <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {fields.map(([label, value]) => <div key={label}>
          <dt className="text-sm text-muted">{label}</dt><dd>{value}</dd>
        </div>)}
      </dl> : <p className="text-muted">Sin datos de contacto registrados.</p>}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <Link className="btn btn-secondary h-auto min-h-11 py-2 leading-snug whitespace-normal" to={`/instituciones/${encodeURIComponent(ies.id)}/modelo`}>
          <BookOpen size={18} aria-hidden />Modelo de calificación
        </Link>
        {canWrite && <>
          <Button variant="ghost" onClick={() => setEditing(true)}>Editar institución</Button>
          <Button variant="ghost" onClick={() => setChanging(true)}>Cambiar estado</Button>
        </>}
      </div>
    </Surface>
    {canWrite && editing && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
      <InstitutionFormModal institution={ies} onClose={() => setEditing(false)}
        onSaved={updated => { setEditing(false); refresh(updated); }} />
    </Suspense>}
    {canWrite && changing && <InstitutionStatusDialog ies={ies} refresh={refresh} close={() => setChanging(false)} />}
  </div>;
}

function InstitutionStatusDialog({ ies, refresh, close }: { ies: Institution; refresh: (updated: Institution) => void; close: () => void }) {
  const options = INSTITUTION_STATUSES.filter(value => value !== ies.status);
  const memoryKey = `institution-status:${ies.id}`;
  const [status, setStatus] = useRemembered<Institution["status"]>(`${memoryKey}/status`, ies.status === "ACTIVE" ? "INACTIVE" : "ACTIVE");
  const [reason, setReason] = useRemembered(`${memoryKey}/reason`, "");
  return <ConfirmationDialog open memoryKey={memoryKey} onOpenChange={open => { if (!open) close(); }}
    title="Cambiar estado de la institución" description={<span className="wrap-anywhere">{ies.name} · {INSTITUTION_STATUS_BADGES[ies.status].label}</span>}
    confirmLabel="Confirmar cambio" tone={status === "INACTIVE" ? "danger" : "primary"}
    onConfirm={async () => {
      let updated: Institution;
      try {
        updated = await institutionService.update(ies.id, { status, reason: reason.trim() || null });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && status === "ACTIVE") {
          throw new Error("Para activar la institución debe tener un modelo de calificación publicado.");
        }
        throw new Error(requestError(error, "No pudimos cambiar el estado. Intenta de nuevo."));
      }
      invalidateInstitutions();
      toast.success("Estado de la institución actualizado");
      refresh(updated);
    }}>
    <div className="grid gap-1.5">
      <label className="field-label mb-0" htmlFor="next-status">Nuevo estado</label>
      <select id="next-status" className="input" value={status} onChange={event => {
        const value = options.find(option => option === event.target.value);
        if (value) setStatus(value);
      }}>
        {options.map(value => <option key={value} value={value}>{INSTITUTION_STATUS_BADGES[value].label}</option>)}
      </select>
      {status === "ACTIVE" && <p className="field-hint mt-0">La activación requiere un modelo de calificación publicado.</p>}
    </div>
    <div className="mt-4 grid gap-1.5">
      <label className="field-label mb-0" htmlFor="ies-reason">Motivo (opcional)</label>
      <textarea id="ies-reason" className="input" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
    </div>
  </ConfirmationDialog>;
}
