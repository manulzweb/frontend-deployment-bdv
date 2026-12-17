import { GradingModelDetailPage } from "~/modules/grading/pages/GradingModelDetailPage";
import type { Route } from "./+types/grading-model-detail";

export function meta() {
  return [{ title: "Plantilla de modelo de calificaciones | Beca de tu Vida" }];
}

export default function GradingModelDetail({ params }: Route.ComponentProps) {
  return <div className="grading-templates"><GradingModelDetailPage modelId={params.id} /></div>;
}
