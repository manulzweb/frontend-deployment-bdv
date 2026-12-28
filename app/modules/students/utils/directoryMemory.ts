import { onSesionCambia } from "~/features/auth/auth";

/**
 * Last search, order and filters of the beneficiaries directory, as its query string, so coming
 * back from another section finds it as it was. In memory only and dropped with the session: the
 * next user never sees it. Written from effects, so it stays empty during SSR.
 */
let remembered = "";

export const recallDirectory = () => remembered;

/** The open file (`ver`) is left out: coming back must not reopen it. */
export function rememberDirectory(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  next.delete("ver");
  remembered = next.toString();
}

if (typeof window !== "undefined") onSesionCambia((usuario) => { if (!usuario) remembered = ""; });
