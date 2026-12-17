import { Navigate } from "react-router";
import { useUsuario } from "~/features/auth/session";
import { InstitutionsPage } from "~/modules/institutions/pages/InstitutionsPage";
import { EmptyState } from "~/shared/ui/primitives";

export function meta() {
  return [{ title: "Instituciones | BDV" }];
}

export default function InstitutionsRoute() {
  const user = useUsuario();
  if (!user) return null;
  if (user.alcance.tipo !== "GLOBAL") {
    return user.alcance.iesId
      ? <Navigate replace to={`/instituciones/${encodeURIComponent(user.alcance.iesId)}/programas`} />
      : <EmptyState title="No tienes una institución asignada" />;
  }
  return <InstitutionsPage />;
}

