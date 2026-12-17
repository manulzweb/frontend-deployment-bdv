import { Link, Outlet, useParams } from "react-router";
import { puedeVerIes } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { EmptyState } from "~/shared/ui/primitives";

export default function InstitutionsLayout() {
  const { id } = useParams();
  const user = useUsuario();
  if (!user) return null;
  if (id && (!puedeVerIes(user, id) || id.length > 100)) {
    return <EmptyState title="Institución fuera de tu alcance"
      action={<Link className="btn btn-secondary" to="/instituciones">Ir a instituciones</Link>} />;
  }
  return <Outlet />;
}
