import { iesDelUsuario } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { InstitutionsPage } from "~/modules/institutions/pages/InstitutionsPage";

export default function InstitutionsRoute() {
  const user = useUsuario();
  // El alcance (no los permisos) decide la vista: alcance global ve el directorio completo.
  const userRole = iesDelUsuario(user) ? "OPERADOR_IES" : "ADMIN";
  return <InstitutionsPage userRole={userRole} userInstitutionId={iesDelUsuario(user)} />;
}
