import { GradingModelPage } from "~/modules/grading-models/pages/GradingModelPage";
import type { Route } from "./+types/institution-grading-model";

export function meta() {
  return [{ title: "Modelo de calificación | BDV" }];
}

export default function InstitutionGradingModel({
  params,
}: Route.ComponentProps) {
  return <GradingModelPage institutionId={params.id} />;
}
