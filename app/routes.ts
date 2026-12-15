import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("request-otp", "routes/request-otp.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("help", "routes/help.tsx"),
  route("login", "routes/login.tsx"),
  // Todo el panel exige sesión y el permiso de cada ruta (ver features/auth/rbac.ts).
  layout("routes/protected.tsx", [
    layout("layouts/dashboard-layout.tsx", [
      route("app", "routes/app.tsx"),
      route("estudiantes", "routes/students.tsx"),
      route("usuarios", "routes/users.tsx"),
      route("instituciones", "routes/institutions-layout.tsx", [
        index("routes/institutions.tsx"),
        route(":id/programas", "routes/institution-programs.tsx"),
        route(":id/modelo", "routes/institution-grading-model.tsx"),
      ]),
  layout("layouts/dashboard-layout.tsx", [
    index("routes/home.tsx"),
    route("beneficiarios", "routes/beneficiaries.tsx"),
    route("beneficiarios/cargar-excel", "routes/beneficiary-import.tsx"),
    route("estudiantes", "routes/students.tsx"),
    route("instituciones", "routes/institutions-layout.tsx", [
      index("routes/institutions.tsx"),
      route(":id/programas", "routes/institution-programs.tsx"),
      route(":id/modelo", "routes/institution-grading-model.tsx"),
    ]),
    route("periods", "routes/periods.tsx"),
  ]),
] satisfies RouteConfig;
