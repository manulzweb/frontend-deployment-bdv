import { Link, useLocation } from "react-router";
import { Construction } from "lucide-react";

/** Pages of the side menu whose module (and backend) is not built yet. */
const MODULES: Record<string, { title: string; summary: string }> = {
  "/admisiones": {
    title: "Admisiones",
    summary: "Aquí se gestionará la admisión de nuevos beneficiarios a la beca.",
  },
  "/seguimiento": {
    title: "Seguimiento",
    summary: "Aquí se registrará el seguimiento académico de cada beneficiario por periodo y corte.",
  },
  "/plan-de-condonacion": {
    title: "Plan de condonación",
    summary: "Aquí se revisarán, aprobarán o rechazarán los planes de condonación.",
  },
  "/reportes": {
    title: "Reportes",
    summary: "Aquí se consultarán y exportarán los reportes consolidados del programa.",
  },
  "/configuracion": {
    title: "Configuración",
    summary: "Aquí se ajustarán los parámetros generales de la plataforma.",
  },
};

export function meta({ location }: { location: { pathname: string } }) {
  return [{ title: `${MODULES[location.pathname]?.title ?? "En construcción"} | BDV` }];
}

export default function UnderConstruction() {
  const { pathname } = useLocation();
  const module = MODULES[pathname] ?? { title: "En construcción", summary: "" };

  return (
    <section className="mx-auto max-w-3xl space-y-4" aria-labelledby="under-construction-title">
      <h1 id="under-construction-title">{module.title}</h1>
      <div className="flex flex-col items-center gap-3 rounded-panel border border-line bg-surface px-6 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-risk-mod/15 text-warning-ink">
          <Construction size={24} aria-hidden="true" />
        </span>
        <h2 className="text-lg">Módulo en construcción</h2>
        <p className="max-w-md text-sm text-muted">
          {module.summary} Estará disponible en una próxima versión.
        </p>
        <Link
          to="/"
          className="mt-2 rounded-control bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90"
        >
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
