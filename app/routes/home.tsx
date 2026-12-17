import { DashboardPage } from "~/modules/dashboard/DashboardPage";

export function meta() {
  return [
    { title: "Inicio | Beca de tu Vida" },
    { name: "description", content: "Resumen del programa Beca de tu Vida: beneficiarios, programas, periodos y vencimientos." },
  ];
}

export default function Home() {
  return <DashboardPage />;
}
