import { BeneficiaryImportPage } from "~/modules/students/pages/BeneficiaryImportPage";

export function meta() {
  return [{ title: "Cargar Excel | Beca de tu Vida" }];
}

export default function BeneficiaryImportRoute() {
  return <BeneficiaryImportPage />;
}
