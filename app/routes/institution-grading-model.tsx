import { InstitutionGradingModelPage } from "~/modules/grading/pages/InstitutionGradingModelPage";
import type { Route } from "./+types/institution-grading-model";

export function meta() {
  return [{ title: "Modelo de calificación | Beca de tu Vida" }];
}

export default function InstitutionGradingModel({ params }: Route.ComponentProps) {
  return <InstitutionGradingModelPage key={params.id} iesId={params.id} />;
}
