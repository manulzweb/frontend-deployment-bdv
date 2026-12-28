import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { ApiError } from "~/shared/api/httpClient";

export function requestError(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 400 || error.status === 422) return "El servidor rechazó los datos enviados. Revisa los campos del formulario.";
    if (error.status === 409) return "Hay un conflicto con el registro actual. Revisa los datos antes de volver a guardar.";
    if (error.status === 429) return "Hay muchas solicitudes. Espera un momento y vuelve a intentar.";
    if (error.status === 403) return "No tienes permiso para realizar esta acción.";
    if (error.status === 404) return "El registro ya no está disponible.";
  }
  return fallback;
}

export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, fallback: string) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ load: typeof load; revision: number; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      data => { if (!controller.signal.aborted) setResult({ load, revision, data }); },
      cause => { if (!controller.signal.aborted) setResult({ load, revision, error: requestError(cause, fallback) }); },
    );
    return () => controller.abort();
  }, [load, revision, fallback]);
  const current = result?.load === load && result.revision === revision ? result : undefined;
  function replaceData(data: T) {
    setResult({ load, revision, data });
  }
  return { data: current?.data, error: current?.error, replaceData, retry: () => setRevision(n => n + 1) };
}

/** Search and filters of the URL, except the page. */
function readFilters(params: URLSearchParams): Record<string, string> {
  return Object.fromEntries([...params].filter(([key]) => key !== "page").map(([key, value]) => [key, value.slice(0, 150)]));
}

/** Directory state kept in the URL. The fields edit a draft, applied together with `apply`. */
export function useDirectory() {
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const applied = readFilters(params);
  const appliedKey = JSON.stringify(applied);
  const [draft, setDraft] = useState(applied);
  const [previous, setPrevious] = useState(appliedKey);
  if (previous !== appliedKey) {
    setPrevious(appliedKey);
    setDraft(applied);
  }
  const requested = Number(params.get("page"));
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;

  function apply() {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(draft)) if (value.trim()) next.set(key, value.trim());
    void setParams(next, { replace: true, preventScrollReset: true, state });
  }

  function goToPage(value: number) {
    const next = new URLSearchParams(params);
    if (value > 1) next.set("page", String(value));
    else next.delete("page");
    void setParams(next, { replace: true, state });
  }

  function reset() {
    setDraft({});
    void setParams({}, { replace: true, preventScrollReset: true, state });
  }
  return {
    params, page, search: (applied.search ?? "").trim(),
    value: (key: string) => draft[key] ?? "",
    edit: (key: string, value: string) => setDraft((current) => ({ ...current, [key]: value })),
    apply, goToPage, reset,
  };
}
