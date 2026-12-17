import { useSyncExternalStore } from "react";

/** Live result of a CSS media query; `false` while rendering on the server. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Breakpoint where the directory switches from list to table and the detail from sheet to side panel. */
export const useIsDesktop = () => useMediaQuery("(min-width: 1024px)");
