import { Outlet, replace } from "react-router";
import { restaurarSesion, usuarioActual } from "~/features/auth/auth";

// Check the cookie on a direct visit before displaying any sign-in form.
export async function clientLoader() {
  const user = usuarioActual() ?? await restaurarSesion().catch(() => null);
  if (user) throw replace("/");
  return null;
}

clientLoader.hydrate = true as const;

export function HydrateFallback() {
  return <main className="grid min-h-dvh place-items-center bg-canvas text-muted" role="status">Verificando sesión…</main>;
}

export default function GuestLayout() {
  return <Outlet />;
}
