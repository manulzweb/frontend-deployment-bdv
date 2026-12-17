import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { Toaster } from "~/shared/ui/sonner";
import { APPEARANCE_BOOT_SCRIPT } from "./shared/theme/appearance";
import { Provider } from "react-redux";
import { onSesionCambia } from "./features/auth/auth";
import { makeStore, sessionEnded } from "./store/store";
import type { Route } from "./+types/root";
// Linked (not a side-effect import) so the server HTML carries the stylesheet: no unstyled flash in dev.
import appStylesheet from "./app.css?url";

export const links: Route.LinksFunction = () => [
  { rel: "icon", type: "image/png", href: "/imgs/escudo-96.png" },
  { rel: "apple-touch-icon", href: "/imgs/escudo-96.png" },
  { rel: "manifest", href: "/manifest.webmanifest" },
  { rel: "stylesheet", href: appStylesheet },
  // Official MIV typeface, served locally and preloaded so text never swaps after paint.
  { rel: "preload", href: "/fonts/local/vw-serial-regular.ttf", as: "font", type: "font/ttf", crossOrigin: "anonymous" },
  { rel: "preload", href: "/fonts/local/vw-serial-bold.ttf", as: "font", type: "font/ttf", crossOrigin: "anonymous" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        {/* viewport-fit=cover lets the app paint under the notch; env(safe-area-inset-*) pads content back.
            interactive-widget makes the Android keyboard resize the layout so bottom UI reacts to it. */}
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
        {/* Status bar matches the top of the page (the translucent header over the canvas) in each scheme. */}
        <meta name="theme-color" content="#f3f6f8" />
        <meta name="color-scheme" content="light dark" />
        {/* Resolves Claro / Oscuro / Sistema before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT_SCRIPT }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Beca de tu Vida" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const [store] = useState(makeStore);
  // Any session end (logout or an expired session) clears the data of the previous user.
  useEffect(
    () =>
      onSesionCambia((usuario) => {
        if (!usuario) store.dispatch(sessionEnded());
      }),
    [store],
  );
  return (
    <Provider store={store}>
      {/* reducedMotion="user": movement is dropped when the OS asks for less motion; fades remain. */}
      <MotionConfig reducedMotion="user">
        <Outlet />
        <Toaster position="top-center" offset={16} gap={8} containerAriaLabel="Notificaciones" />
      </MotionConfig>
    </Provider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "¡Ups!";
  let details = "Ocurrió un error inesperado.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : "Error";
    details =
      error.status === 404
        ? "La página solicitada no existe."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="pt-16 p-4 container mx-auto">
      <h1>{message}</h1>
      <p>{details}</p>
      {stack && (
        <pre className="w-full p-4 overflow-x-auto">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
