import { useCallback, useEffect, useSyncExternalStore } from "react";

export type Appearance = "light" | "dark" | "system";
export const APPEARANCE_KEY = "bdv:appearance";
export const APPEARANCE_LABELS: Record<Appearance, string> = { light: "Claro", dark: "Oscuro", system: "Sistema" };

/**
 * Inline script for <head>: resolves the stored appearance before the first paint,
 * so the page never flashes the wrong theme.
 */
export const APPEARANCE_BOOT_SCRIPT = `(()=>{try{var a=localStorage.getItem("${APPEARANCE_KEY}")||"system";var d=a==="dark"||(a==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";document.documentElement.dataset.appearance=a}catch(e){document.documentElement.dataset.theme="light"}})()`;

const listeners = new Set<() => void>();

function read(): Appearance {
  if (typeof localStorage === "undefined") return "system";
  const value = localStorage.getItem(APPEARANCE_KEY);
  return value === "light" || value === "dark" ? value : "system";
}

function apply(appearance: Appearance) {
  const dark = appearance === "dark" || (appearance === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.appearance = appearance;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0a1520" : "#f3f6f8");
}

export function setAppearance(appearance: Appearance) {
  localStorage.setItem(APPEARANCE_KEY, appearance);
  apply(appearance);
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

/** Current preference plus a setter; follows the OS while the preference is "Sistema". */
export function useAppearance() {
  const appearance = useSyncExternalStore(subscribe, read, () => "system" as Appearance);
  useEffect(() => {
    apply(appearance);
    if (appearance !== "system") return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => apply("system");
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, [appearance]);
  const set = useCallback((value: Appearance) => setAppearance(value), []);
  return [appearance, set] as const;
}

/** Resolved theme for charts, which need concrete colors. */
export function useResolvedTheme(): "light" | "dark" {
  return useSyncExternalStore(
    (notify) => {
      const observer = new MutationObserver(notify);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => observer.disconnect();
    },
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light",
  );
}
