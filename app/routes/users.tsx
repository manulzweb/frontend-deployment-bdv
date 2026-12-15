import { UsersPage } from "~/modules/users/pages/UsersPage";

export function meta() { return [{ title: "Usuarios | Beca de tu Vida" }]; }

export default function UsersRoute() {
  return <UsersPage />;
}
