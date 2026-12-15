import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { restaurarSesion, usuarioActual } from "../features/auth/auth";
import { puedeNavegar } from "../features/auth/rbac";
import { AccesoDenegado, useUsuario } from "../features/auth/session";

/** Exige sesión y el permiso de la ruta (RBAC). El backend vuelve a autorizar cada llamada. */
export default function Protected() {
  const location = useLocation();
  const user = useUsuario();
  const [ready, setReady] = useState(() => usuarioActual() !== null);
  useEffect(() => {
    if (usuarioActual()) { setReady(true); return; }
    let active = true;
    restaurarSesion().catch(() => null).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  if (!ready) return <main className="protected-page" role="status">Verificando sesión…</main>;
  if (!user) return <Navigate to="/" replace state={{ from: location.pathname }} />;
  if (!puedeNavegar(user, location.pathname)) return <AccesoDenegado />;
  return <Outlet />;
}
