import { Outlet } from "react-router";

/**
 * Parent route for /instituciones. Wraps the list (index) and the subroutes
 * /instituciones/:id/programas and /instituciones/:id/modelo.
 * Put anything those screens share here (breadcrumb, header, institution loader).
 */
export default function InstitutionsLayout() {
  return <Outlet />;
}
