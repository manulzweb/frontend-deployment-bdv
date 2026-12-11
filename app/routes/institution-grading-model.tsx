import { Link } from "react-router";
import type { Route } from "./+types/institution-grading-model";

export function meta() {
  return [{ title: "Modelo de calificación | BDV" }];
}

/** 
 * Placeholder until the grading model configuration is implemented.
 * This will be completed in the US-03
*/
export default function InstitutionGradingModel({ params }: Route.ComponentProps) {
  return (
    <section className="mx-auto max-w-4xl space-y-4 p-6">
      <Link to="/instituciones" className="text-sm text-muted hover:text-ink">
        ← Volver a instituciones
      </Link>
      <h1>Modelo de calificación</h1>
      <div className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
        La configuración del modelo de calificación de la institución{" "}
        <code>{params.id}</code> estará disponible próximamente.
      </div>
    </section>
  );
}
