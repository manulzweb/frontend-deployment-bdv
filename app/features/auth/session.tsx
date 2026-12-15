import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { onSesionCambia, usuarioActual } from "./auth";
import { cumple, type Requisito } from "./rbac";
import type { Usuario } from "./schemas";

/** Usuario de la sesión actual; se actualiza en login, logout o vencimiento. */
export function useUsuario(): Usuario | null {
  const [usuario, setUsuario] = useState<Usuario | null>(usuarioActual);
  useEffect(() => onSesionCambia(setUsuario), []);
  return usuario;
}

export function usePermiso(requisito: Requisito): boolean {
  return cumple(useUsuario(), requisito);
}

/** Muestra `children` solo si el usuario tiene alguno de los permisos; si no, `fallback`. */
export function SiPermiso({ requisito, children, fallback = null }: { requisito: Requisito; children: ReactNode; fallback?: ReactNode }) {
  return usePermiso(requisito) ? children : fallback;
}

export function AccesoDenegado() {
  return (
    <section className="mx-auto max-w-xl p-8 text-center" role="alert">
      <h1>Acceso no autorizado</h1>
      <p className="mt-2 text-sm text-muted">Tu rol no tiene permiso para ver esta sección. Si crees que es un error, contacta a un administrador.</p>
      <Link to="/app" className="mt-4 inline-block text-sm font-bold text-secondary hover:underline">Volver al inicio</Link>
    </section>
  );
}
