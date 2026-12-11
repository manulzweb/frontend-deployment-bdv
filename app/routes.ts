import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  layout("layouts/dashboard-layout.tsx", [
    index("routes/home.tsx"),
    route("estudiantes", "routes/estudiantes.tsx"),
    route("institutions", "routes/institutions.tsx"),
  ]),
] satisfies RouteConfig;