import { Link, useParams, useSearchParams } from "react-router";
import { ChevronRight, ClipboardList, Gauge, SlidersHorizontal } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { puedeNavegar, puedeVerIes, iesDelUsuario } from "~/features/auth/rbac";
import { EmptyState, PageHeader, Surface, ErrorState } from "~/shared/ui/primitives";
import { Select } from "~/modules/grading/components/fields";
import { InstitutionGradingModelPage } from "~/modules/grading/pages/InstitutionGradingModelPage";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { SelfReportFormConfigPage } from "~/modules/self-reports/SelfReportFormConfigPage";
import { RiskEditor } from "~/modules/settings/RiskEditor";

const sections = [
  {
    to: "/configuracion/riesgo",
    title: "Motor de riesgo",
    icon: Gauge,
    description: "Política global, ponderaciones y umbrales por institución.",
  },
  {
    to: "/configuracion/calificaciones",
    title: "Modelos de calificación",
    icon: SlidersHorizontal,
    description: "Catálogo, versiones y asignaciones por institución o programa.",
  },
  {
    to: "/configuracion/autorreportes",
    title: "Formulario de autorreporte",
    icon: ClipboardList,
    description: "Banco de preguntas, versiones activas y puntajes de tendencia.",
  },
];
export default function Settings() {
  const user = useUsuario();
  const { section } = useParams();
  const [query, setQuery] = useSearchParams();
  const { institutions, loading, error } = useInstitutions(!!section && section !== "autorreportes");
  if (!section)
    return (
      <div className="grid gap-6">
        <PageHeader title="Configuración" />
        <div className="grid gap-4 md:grid-cols-2">
          {sections
            .filter((item) => puedeNavegar(user, item.to))
            .map(({ title, to, description, icon: Icon }) => (
              <Link key={to} to={to} className="rounded-3xl hover:text-secondary">
                <Surface className="flex h-full items-center gap-4 p-5 sm:p-7">
                  <span className="rounded-2xl bg-primary-soft p-3 text-secondary">
                    <Icon aria-hidden />
                  </span>
                  <div className="flex-1">
                    <h2 className="text-xl">{title}</h2>
                    <p className="mt-1 text-muted">{description}</p>
                  </div>
                  <ChevronRight aria-hidden />
                </Surface>
              </Link>
            ))}
        </div>
      </div>
    );
  if (section === "autorreportes") {
    if (!puedeNavegar(user, "/configuracion/autorreportes")) {
      return (
        <div className="grid gap-6">
          <PageHeader title="Formulario de autorreporte" />
          <Surface className="p-6">
            <EmptyState
              title="Sin acceso a esta configuración"
              description="Solo el Administrador con permiso de configuración puede administrar el formulario de autorreporte."
            />
          </Surface>
        </div>
      );
    }
    return <SelfReportFormConfigPage />;
  }
  const risk = section === "riesgo";
  const options = institutions.filter((i) => puedeVerIes(user, i.id));
  const requested = iesDelUsuario(user) ?? query.get("ies");
  const institution = options.find((i) => i.id === requested);
  const scope = institution?.id ?? (risk && !requested ? "global" : "");
  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        title={risk ? "Motor de riesgo" : "Modelos de calificación"}
        actions={
          !risk && puedeNavegar(user, "/modelos") ? (
            <Link className="btn btn-primary" to="/modelos">
              Abrir catálogo
            </Link>
          ) : undefined
        }
      />
      <Surface className="grid gap-3 p-5">
        <label>
          <span className="field-label">{risk ? "Alcance" : "Institución"}</span>
          <Select
            disabled={!!iesDelUsuario(user)}
            value={scope}
            onChange={(e) =>
              setQuery(e.target.value === "global" || !e.target.value ? {} : { ies: e.target.value })
            }
          >
            {risk && <option value="global">Configuración global</option>}
            {(!risk || !scope) && <option value="">Elige una institución</option>}
            {options.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </Select>
        </label>
        {loading ? (
          <span role="status">Cargando instituciones…</span>
        ) : error ? (
          <ErrorState message={error} onRetry={() => window.location.reload()} />
        ) : requested && !institution ? (
          <p role="alert">Institución no disponible.</p>
        ) : !options.length ? (
          <p>No hay instituciones disponibles.</p>
        ) : null}
      </Surface>
      {scope &&
        (risk ? (
          <RiskEditor key={scope} scope={scope} name={institution?.name ?? "Configuración global"} />
        ) : (
          <InstitutionGradingModelPage embedded key={scope} iesId={scope} />
        ))}
    </div>
  );
}

export function meta() { return [{ title: "Configuración | Beca de tu Vida" }]; }
