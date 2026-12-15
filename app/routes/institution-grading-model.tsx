import { Link } from "react-router";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import type { Route } from "./+types/institution-grading-model";

export function meta() {
  return [{ title: "Modelo de calificación | BDV" }];
}

/** 
 * Placeholder until the grading model configuration is implemented.
 * This will be completed in the US-03
*/
export default function InstitutionGradingModel({ params }: Route.ComponentProps) {
  const { nameOf } = useInstitutions();
  return (
    <section className="mx-auto max-w-4xl space-y-4 p-6">
      <Link to="/instituciones" className="text-sm text-muted hover:text-ink">
        ← Volver a instituciones
      </Link>
      <h1>Modelo de calificación</h1>
      <div className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
        La configuración del modelo de calificación de {nameOf(params.id)} estará
        disponible próximamente.
      </div>
    </section>
  );
}
