import { useEffect, useState } from "react";
import { onSesionCambia, usuarioActual } from "./auth";
import type { Usuario } from "./schemas";

/** Usuario de la sesión actual; se actualiza en login, logout o vencimiento. */
export function useUsuario(): Usuario | null {
  const [usuario, setUsuario] = useState<Usuario | null>(usuarioActual);
  useEffect(() => onSesionCambia(setUsuario), []);
  return usuario;
}
