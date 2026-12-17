import { GradingModelDetailPage } from "~/modules/grading/pages/GradingModelDetailPage";
import type { Route } from "./+types/grading-model-detail";

export function meta() {
  return [{ title: "Modelo de calificación | Beca de tu Vida" }];
}

export default function GradingModelDetail({ params }: Route.ComponentProps) {
  return <GradingModelDetailPage modelId={params.id} />;
}
