import { GradingModelsPage } from "~/modules/grading/pages/GradingModelsPage";

export function meta() {
  return [{ title: "Plantillas de modelo de calificaciones | Beca de tu Vida" }];
}

export default function GradingModels() {
  return <div className="grading-templates"><GradingModelsPage /></div>;
}
