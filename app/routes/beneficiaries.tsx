import { BeneficiariesPage } from "~/modules/students/pages/BeneficiariesPage";

export function meta({ location }: { location: { search: string } }) {
  const registering = new URLSearchParams(location.search).get("registrar") === "1";
  return [{ title: registering ? "Registrar beneficiario | BDV" : "Beneficiarios | BDV" }];
}

export default function BeneficiariesRoute() {
  return <BeneficiariesPage />;
}
