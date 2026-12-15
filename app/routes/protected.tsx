import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { restaurarSesion, usuarioActual } from "../features/auth/auth";
import { puedeNavegar } from "../features/auth/rbac";
import { AccesoDenegado, useUsuario } from "../features/auth/session";

/** Exige sesión y el permiso de la ruta (RBAC). El backend vuelve a autorizar cada llamada. */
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

  if (!ready) return <main className="protected-page" role="status">Verificando sesión…</main>;
  if (!user) return null;
  if (!puedeNavegar(user, location.pathname)) return <AccesoDenegado />;
  return <Outlet />;
}
