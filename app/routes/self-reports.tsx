import { SelfReportsManagementView } from "~/modules/self-reports/SelfReportsManagementView";

export function meta() {
  return [{ title: "Autorreportes | Beca de tu Vida" }];
}

export default function SelfReportsRoute() {
  return <SelfReportsManagementView />;
}
