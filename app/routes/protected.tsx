import { useEffect, useState } from "react";
import { puedeNavegar } from "../features/auth/rbac";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { restaurarSesion, usuarioActual } from "../features/auth/auth";
import { useUsuario } from "../features/auth/session";

/** Exige sesión. El backend vuelve a autorizar cada llamada. */
export default function Protected() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useUsuario();
  const [ready, setReady] = useState(() => usuarioActual() !== null);

  useEffect(() => {
    if (usuarioActual()) { setReady(true); return; }
    let active = true;
    restaurarSesion().catch(() => null).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  // Sin sesión se va al login una sola vez. <Navigate state={...}> crea un objeto nuevo
  // en cada render y, con la navegación pendiente, vuelve a navegar sin fin.
  const sinSesion = ready && !user;
  useEffect(() => {
    if (sinSesion) navigate("/login", { replace: true, state: { from: location.pathname } });
    // Solo cuando cambia el estado de la sesión, no en cada cambio de ruta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinSesion]);

  if (!ready) return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 bg-canvas" role="status">
      <img src="/dashboard/barranquilla.svg" alt="" className="h-12 w-auto opacity-90 dark:brightness-0 dark:invert" />
      <span className="size-6 animate-spin rounded-full border-2 border-line-strong border-t-accent motion-reduce:animate-none" aria-hidden />
      <span className="text-[15px] text-muted">Verificando sesión…</span>
    </main>
  );
  if (!user) return null;
  if (!puedeNavegar(user, location.pathname)) return <Navigate to="/" replace />;
  return <Outlet />;
}
