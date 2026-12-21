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

export function useDirectory() {
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const search = (params.get("search") ?? "").slice(0, 150);
  const [input, setInput] = useState(search);
  const [previous, setPrevious] = useState(search);
  if (previous !== search) {
    setPrevious(search);
    setInput(search);
  }
  const requested = Number(params.get("page"));
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;

  useEffect(() => {
    if (input.trim() === search) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (input.trim()) next.set("search", input.trim());
      else next.delete("search");
      next.delete("page");
      void setParams(next, { replace: true, preventScrollReset: true, state });
    }, 300);
    return () => clearTimeout(timer);
  }, [input, search, params, setParams, state]);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    void setParams(next, { replace: true, preventScrollReset: key !== "page", state });
  }

  function reset() {
    setInput("");
    void setParams({}, { replace: true, preventScrollReset: true, state });
  }
  return { params, input, setInput, search: search.trim(), page, change, reset };
}
