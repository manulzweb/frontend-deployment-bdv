import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("request-otp", "routes/request-otp.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("help", "routes/help.tsx"),
  layout("routes/protected.tsx", [route("app", "routes/app.tsx")]),
  route("login", "routes/login.tsx"),
  layout("layouts/dashboard-layout.tsx", [
    route("estudiantes", "routes/students.tsx"),
    route("instituciones", "routes/institutions-layout.tsx", [
      index("routes/institutions.tsx"),
      route(":id/programas", "routes/institution-programs.tsx"),
      route(":id/modelo", "routes/institution-grading-model.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
