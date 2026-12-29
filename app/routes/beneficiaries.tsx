import { BeneficiariesPage } from "~/modules/students/pages/BeneficiariesPage";

export function meta({ location }: { location: { search: string } }) {
  const registering = new URLSearchParams(location.search).get("registrar") === "1";
  return [{ title: registering ? "Registrar beneficiario | Beca de tu Vida" : "Beneficiarios | Beca de tu Vida" }];
}

export default function BeneficiariesRoute() {
  return <BeneficiariesPage />;
}
