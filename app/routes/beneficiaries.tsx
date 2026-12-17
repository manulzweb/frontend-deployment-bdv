import { BeneficiariesPage } from "~/modules/students/pages/BeneficiariesPage";

export function meta() {
  return [{ title: "Registrar beneficiario | BDV" }];
}

export default function BeneficiariesRoute() {
  return <BeneficiariesPage />;
}
