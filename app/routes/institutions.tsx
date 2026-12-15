import { iesDelUsuario, tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { InstitutionsPage } from "~/modules/institutions/pages/InstitutionsPage";

export default function InstitutionsRoute() {
  const user = useUsuario();
  // Quien configura IES ve el directorio; el resto (operador) solo su institución.
  const userRole = tienePermiso(user, "ies:configurar") ? "ADMIN" : "OPERADOR_IES";
  return <InstitutionsPage userRole={userRole} userInstitutionId={iesDelUsuario(user)} />;
}
