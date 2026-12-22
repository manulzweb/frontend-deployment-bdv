import type { LinksFunction } from "react-router";

/** Brand typefaces are preloaded only on auth routes, where they are used at first paint. */
export const authFontLinks: LinksFunction = () => [
  {
    rel: "preload",
    href: "/fonts/local/vw-serial-regular.woff2",
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
  {
    rel: "preload",
    href: "/fonts/local/vw-serial-bold.woff2",
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
];
