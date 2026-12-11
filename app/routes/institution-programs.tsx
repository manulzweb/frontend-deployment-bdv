import { Link } from "react-router";
import type { Route } from "./+types/institution-programs";

export function meta() {
  return [{ title: "Programas académicos | BDV" }];
}

/** Placeholder until HU-02 (academic programs) is implemented. */
export default function InstitutionPrograms({ params }: Route.ComponentProps) {
  return (
    <section className="mx-auto max-w-4xl space-y-4 p-6">
      <Link to="/instituciones" className="text-sm text-muted hover:text-ink">
        ← Volver a instituciones
      </Link>
      <h1>Programas académicos</h1>
      <div className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
        La gestión de programas de la institución <code>{params.id}</code> estará
        disponible próximamente (HU-02).
      </div>
    </section>
  );
}
