import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  layout("layouts/dashboard-layout.tsx", [
    index("routes/home.tsx"),
    route("estudiantes", "routes/students.tsx"),
    route("instituciones", "routes/institutions-layout.tsx", [
      index("routes/institutions.tsx"),
      route(":id/programas", "routes/institution-programs.tsx"),
      route(":id/modelo", "routes/institution-grading-model.tsx"),
    ]),
    route("periodos", "routes/periods.tsx"),
  ]),
] satisfies RouteConfig;
