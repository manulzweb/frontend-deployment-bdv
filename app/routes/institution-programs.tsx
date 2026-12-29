import { ProgramsPage } from "~/modules/programs/pages/ProgramsPage";
import type { Route } from "./+types/institution-programs";

export function meta() {
  return [{ title: "Programas académicos | Beca de tu Vida" }];
}

export default function InstitutionPrograms({ params }: Route.ComponentProps) {
  return <ProgramsPage key={params.id} institutionId={params.id} />;
}
