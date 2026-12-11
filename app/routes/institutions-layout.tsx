import { Outlet } from "react-router";

/**
 * Ruta padre de /instituciones. Envuelve el listado (index) y las subrutas
 * /instituciones/:id/programas y /instituciones/:id/modelo.
 * Aquí va lo que compartan esas pantallas (breadcrumb, encabezado, loader de la institución).
 */
export default function InstitutionsLayout() {
  return <Outlet />;
}
