import { BeneficiaryImportPage } from "~/modules/students/pages/BeneficiaryImportPage";

export function meta() {
  return [{ title: "Cargar Excel | BDV" }];
}

export default function BeneficiaryImportRoute() {
  return <BeneficiaryImportPage />;
}
