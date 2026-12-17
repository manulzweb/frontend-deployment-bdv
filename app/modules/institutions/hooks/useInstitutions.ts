import { useCallback, useEffect, useMemo, useState } from "react";
import { institutionService } from "../services/institutionService";
import type { Institution } from "../types/institution.types";
import { onSesionCambia } from "~/features/auth/auth";

/**
 * Shared catalog: every screen that needs IES names reuses one request instead of
 * downloading every page again (bursts of these triggered the backend's 429 limit).
 */
const CACHE_TTL_MS = 60_000;
let cache: { at: number; list: Institution[] } | null = null;
let pending: Promise<Institution[]> | null = null;

export function loadInstitutions(force = false): Promise<Institution[]> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return Promise.resolve(cache.list);
  if (pending) return pending;
  const request: Promise<Institution[]> = institutionService.getAll()
    .then((list) => {
      if (pending === request) cache = { at: Date.now(), list };
      return list;
    })
    .finally(() => { if (pending === request) pending = null; });
  pending = request;
  return request;
}

/** Call after creating or editing an IES so the next read is fresh. */
export function invalidateInstitutions() { cache = null; pending = null; }

if (typeof window !== "undefined") onSesionCambia((usuario) => { if (!usuario) invalidateInstitutions(); });

/**
 * IES visible to the user, and their names by id, so views never show a raw id.
 * While the list loads, unknown ids read "Cargando…" instead of "IES no disponible".
 */
export function useInstitutions(enabled = true) {
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [error, setError] = useState("");
  // Whether the request of the current enabled cycle has answered. Cleared when disabled, so a
  // re-enabled hook starts loading again instead of showing the previous answer as settled.
  const [answered, setAnswered] = useState(false);
  const loading = enabled && !answered;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadInstitutions().then(
      (list) => {
        if (!active) return;
        setInstitutions(list);
        setAnswered(true);
      },
      (cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar las instituciones.");
        setAnswered(true);
      },
    );
    return () => {
      active = false;
      setAnswered(false);
    };
  }, [enabled]);

  const names = useMemo(() => new Map(institutions.map((ies) => [ies.id, ies.name])), [institutions]);
  const nameOf = useCallback(
    (id: string | null | undefined) => {
      if (!id) return "—";
      return names.get(id) || (loading ? "Cargando…" : "IES no disponible");
    },
    [names, loading],
  );

  return { institutions, nameOf, loading, error };
}
