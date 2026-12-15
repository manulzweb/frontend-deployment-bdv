import { BeneficiaryImportPage } from "~/modules/students/pages/BeneficiaryImportPage";

export function meta() {
  return [{ title: "Carga masiva Excel | BDV" }];
}

export default function BeneficiaryImportRoute() {
  return <BeneficiaryImportPage />;
}
