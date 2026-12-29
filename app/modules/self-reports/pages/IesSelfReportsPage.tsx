import { ClipboardList } from "lucide-react";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { EmptyState, PageHeader, Surface } from "~/shared/ui/primitives";
import { SelfReportList } from "../components/SelfReportList";

/** Self-reports as the institution (its own students) and the Secretaría (every university) follow them. */
export function IesSelfReportsPage() {
  const allowed = puedeNavegar(useUsuario(), "/autorreportes");
  return (
    <div className="grid gap-6">
      {allowed ? <SelfReportList /> : (
        <>
          <PageHeader title="Autorreportes" />
          <Surface className="p-0"><EmptyState icon={<ClipboardList size={24} />} title="No tienes acceso a los autorreportes" description="Esta sección es para la institución y la Secretaría." /></Surface>
        </>
      )}
    </div>
  );
}
