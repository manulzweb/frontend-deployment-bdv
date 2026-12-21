import { lazy, Suspense } from "react";
import { FileSpreadsheet, Lock } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { notifyDataChanged } from "~/shell/data";
import { EmptyState, ErrorState, PageHeader } from "~/shared/ui/primitives";
import { StudentsPage } from "./StudentsPage";

const BeneficiaryForm = lazy(() => import("../components/BeneficiaryForm").then(m => ({ default: m.BeneficiaryForm })));

/** Registration of beneficiaries: one at a time here, many at once with the Excel import. */
export function BeneficiariesPage() {
  const [params] = useSearchParams();
  return params.get("registrar") === "1" ? <Registration /> : <StudentsPage beneficiaries />;
}

function Registration() {
  const usuario = useUsuario();
  const navigate = useNavigate();
  const canManage = usuario?.permisos.includes("estudiantes:gestionar") ?? false;
  const scopeIesId = usuario && usuario.alcance.tipo !== "GLOBAL" ? usuario.alcance.iesId ?? null : null;
  const { institutions, nameOf, error: institutionError } = useInstitutions(canManage);
  const sorted = [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={<Link to="/beneficiarios" className="inline-flex min-h-11 items-center hover:text-ink">Beneficiarios</Link>}
        title="Registrar beneficiario"
        subtitle="Incorpora a un estudiante al programa de becas. Para varios a la vez, usa la plantilla de Excel."
        actions={canManage && (
          <Link to="/beneficiarios/cargar-excel" className="btn btn-secondary">
            <FileSpreadsheet size={18} aria-hidden />Cargar Excel
          </Link>
        )}
      />

      {!canManage ? (
        <div className="surface">
          <EmptyState icon={<Lock size={26} aria-hidden />} title="No tienes permiso para registrar beneficiarios"
            description="Puedes consultar a los beneficiarios activos en el directorio."
            action={<Link to="/beneficiarios" className="btn btn-secondary">Ver beneficiarios</Link>} />
        </div>
      ) : (
        <>
          {institutionError && !scopeIesId && <ErrorState message={`No se pudieron cargar las instituciones. ${institutionError}`} />}
          <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
            <BeneficiaryForm
              institutions={sorted}
              scopeIesId={scopeIesId}
              institutionName={nameOf}
              onSaved={(student) => {
                notifyDataChanged();
                toast.success(`${student.fullName} quedó registrado`, {
                  description: "El formulario conserva la institución, el programa y la convocatoria.",
                  action: { label: "Ver ficha", onClick: () => navigate(`/beneficiarios?ver=${encodeURIComponent(student.id)}`) },
                });
              }}
            />
          </Suspense>
        </>
      )}
    </div>
  );
}
