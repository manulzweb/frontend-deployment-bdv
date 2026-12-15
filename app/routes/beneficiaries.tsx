import { BeneficiariesPage } from "~/modules/students/pages/BeneficiariesPage";

export function meta() {
  return [{ title: "Beneficiarios | BDV" }];
}

export default function BeneficiariesRoute() {
  return <BeneficiariesPage />;
}
