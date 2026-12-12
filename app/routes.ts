import { type RouteConfig, index, route, layout } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("request-otp", "routes/request-otp.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("help", "routes/help.tsx"),
  layout("routes/protected.tsx", [route("app", "routes/app.tsx")]),
] satisfies RouteConfig;
