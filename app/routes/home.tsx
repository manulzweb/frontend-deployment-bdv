import { useUsuario } from "~/features/auth/session";
import { DashboardPage } from "~/modules/dashboard/DashboardPage";
import { OperatorHomePage } from "~/modules/dashboard/OperatorHomePage";
import { SupervisorHomePage } from "~/modules/dashboard/SupervisorHomePage";

export function meta() {
  return [
    { title: "Inicio | Beca de tu Vida" },
    { name: "description", content: "Resumen del programa Beca de tu Vida: beneficiarios, programas, periodos y vencimientos." },
  ];
}

export default function Home() {
  const usuario = useUsuario();
  if (usuario?.rol === "OPERADOR") return <OperatorHomePage />;
  if (usuario?.rol === "SUPERVISOR") return <SupervisorHomePage />;
  return <DashboardPage />;
}
