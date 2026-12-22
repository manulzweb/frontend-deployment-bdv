import { lazy, Suspense, useCallback, useState } from "react";
import { Plus } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useUsuario } from "~/features/auth/session";
import { Button, EmptyState, PageHeader } from "~/shared/ui/primitives";
import { Directory } from "../components/Directory";
import { InstitutionTable } from "../components/InstitutionTable";
import { INSTITUTION_STATUSES, INSTITUTION_STATUS_BADGES } from "../constants/institutionStatus";
import { useDirectory, useResource } from "../hooks/useDirectory";
import { institutionService } from "../services/institutionService";

const InstitutionFormModal = lazy(() => import("../components/InstitutionFormModal").then(m => ({ default: m.InstitutionFormModal })));

export function InstitutionsPage() {
  const user = useUsuario();
  if (!user) return null;
  if (user.alcance.tipo !== "GLOBAL") {
    return user.alcance.iesId
      ? <Navigate replace to={`/instituciones/${encodeURIComponent(user.alcance.iesId)}/programas`} />
      : <EmptyState title="No tienes una institución asignada" />;
  }
  return <InstitutionDirectory />;
}

function InstitutionDirectory() {
  const canWrite = useUsuario()?.permisos.includes("ies:configurar");
  const navigate = useNavigate();
  const location = useLocation();
  const [creating, setCreating] = useState(false);
  const filters = useDirectory();
  const { page, search, params, change } = filters;
  const status = INSTITUTION_STATUSES.find(value => value === params.get("status"));
  const list = useResource(useCallback((signal: AbortSignal) => institutionService.getPage(page, { search, status }, signal),
    [page, search, status]), "No pudimos consultar las instituciones.");

  return <div className="grid min-w-0 gap-6">
    <PageHeader title="Instituciones" subtitle="Consulta los datos de cada institución y sus programas académicos."
      actions={canWrite && <Button onClick={() => setCreating(true)}><Plus size={18} />Nueva institución</Button>} />
    <Directory filters={filters} placeholder="Buscar por nombre o NIT" filtered={Boolean(status || search)}
      meta={list.data?.meta} error={list.error} retry={list.retry} empty="Aún no hay instituciones registradas"
      controls={<select className="input sm:w-auto" aria-label="Estado de la institución"
        value={status ?? ""} onChange={e => change("status", e.target.value)}>
        <option value="">Todos los estados</option>
        {INSTITUTION_STATUSES.map(value => <option key={value} value={value}>{INSTITUTION_STATUS_BADGES[value].label}</option>)}
      </select>}>
      {list.data && <InstitutionTable institutions={list.data.data} />}
    </Directory>
    {canWrite && creating && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
      <InstitutionFormModal institution={null} onClose={() => setCreating(false)}
        onSaved={ies => {
          setCreating(false);
          void navigate(`/instituciones/${encodeURIComponent(ies.id)}/programas`, { state: { directorySearch: location.search } });
        }} />
    </Suspense>}
  </div>;
}
