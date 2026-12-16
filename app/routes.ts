import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("request-otp", "routes/request-otp.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("help", "routes/help.tsx"),
  // Todo el panel exige sesión.
  layout("routes/protected.tsx", [
    layout("layouts/dashboard-layout.tsx", [
      index("routes/home.tsx"),
      route("beneficiarios", "routes/beneficiaries.tsx"),
      route("beneficiarios/cargar-excel", "routes/beneficiary-import.tsx"),
      route("estudiantes", "routes/students.tsx"),
      route("usuarios", "routes/users.tsx"),
      route("instituciones", "routes/institutions-layout.tsx", [
        index("routes/institutions.tsx"),
        route(":id/programas", "routes/institution-programs.tsx"),
        route(":id/modelo", "routes/institution-grading-model.tsx"),
      ]),
      route("bitacora", "routes/audit.tsx"),
      route("periods", "routes/periods.tsx"),
      // Módulos sin backend todavía: cada uno abre su página "En construcción".
      route("admisiones", "routes/under-construction.tsx", { id: "admisiones" }),
      route("seguimiento", "routes/under-construction.tsx", { id: "seguimiento" }),
      route("plan-de-condonacion", "routes/under-construction.tsx", { id: "plan-de-condonacion" }),
      route("reportes", "routes/under-construction.tsx", { id: "reportes" }),
      route("configuracion", "routes/under-construction.tsx", { id: "configuracion" }),
    ]),
  ]),
] satisfies RouteConfig;
