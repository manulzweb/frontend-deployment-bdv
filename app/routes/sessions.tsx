import { SessionsPage } from "~/modules/sessions/SessionsPage";

export function meta() {
  return [{ title: "Sesiones abiertas | Beca de tu Vida" }];
}

export default function SessionsRoute() {
  return <SessionsPage />;
}
