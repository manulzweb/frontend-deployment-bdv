import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  layout("layouts/guest-layout.tsx", [
    route("login", "routes/login.tsx"),
    route("request-otp", "routes/request-otp.tsx"),
    route("forgot-password", "routes/forgot-password.tsx"),
    route("reset-password", "routes/reset-password.tsx"),
  ]),
  route("ayuda", "routes/help.tsx"),
  route("help", "routes/legacy-help.ts"),
  route("periods", "routes/legacy-periods.ts"),
  // Todo el panel exige sesión.
  layout("layouts/protected-layout.tsx", [
    layout("layouts/dashboard-layout.tsx", [
      index("routes/home.tsx"),
      route("beneficiarios", "routes/beneficiaries.tsx"),
      route("beneficiarios/cargar-excel", "routes/beneficiary-import.tsx"),
      route("estudiantes", "routes/students.tsx"),
      route("mi-seguimiento", "routes/student-tracking.tsx"),
      route("autorreporte", "routes/self-report.tsx"),
      route("autorreportes", "routes/ies-self-reports.tsx"),
      route("sesiones", "routes/sessions.tsx"),
      route("plan-condonacion", "routes/condonation-plans.tsx"),
      route("alertas", "routes/alerts.tsx"),
      route("reportes", "routes/reports.tsx"),
      route("promociones", "routes/promotions.tsx"),
      route("cierres", "routes/closures.tsx"),
      route("configuracion/:section?", "routes/settings.tsx"),
      route("usuarios", "routes/users.tsx"),
      route("instituciones", "layouts/institutions-layout.tsx", [
        index("routes/institutions.tsx"),
        route(":id/programas", "routes/institution-programs.tsx"),
        route(":id/modelo", "routes/institution-grading-model.tsx"),
      ]),
      layout("layouts/grading-layout.tsx", [
        route("modelos", "routes/grading-models.tsx"),
        route("modelos/:id", "routes/grading-model-detail.tsx"),
      ]),
      route("bitacora", "routes/audit.tsx"),
      route("periodos", "routes/periods.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
