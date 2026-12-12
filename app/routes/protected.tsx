import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { restaurarSesion, usuarioActual, type Usuario } from "../features/auth/auth";

export default function Protected() {
  const location = useLocation();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Usuario | null>(null);
  useEffect(() => {
    let active = true;
    const current = usuarioActual();
    if (current) { setUser(current); setReady(true); return; }
    restaurarSesion().then((result) => { if (active) { setUser(result); setReady(true); } }).catch(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  if (!ready) return <main className="protected-page" role="status">Verificando sesión…</main>;
  if (!user) return <Navigate to="/" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
