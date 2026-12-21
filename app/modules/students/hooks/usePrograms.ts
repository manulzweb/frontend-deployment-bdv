import { useCallback, useEffect, useMemo, useState } from "react";
import { onSesionCambia } from "~/features/auth/auth";
import { beneficiaryService, type Program } from "../services/beneficiaryService";

/**
 * Program catalog shared by the directory, the detail and the registration form.
 * One request chain per IES (`GET /programs?iesId=`), or one for every visible
 * program (`iesId = ""`), cached for a minute so screens never burst the 429 limit.
 */
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; list: Program[] }>();
const pending = new Map<string, Promise<Program[]>>();

export function loadPrograms(iesId = ""): Promise<Program[]> {
  const fresh = (key: string) => {
    const entry = cache.get(key);
    return entry && Date.now() - entry.at < CACHE_TTL_MS ? entry.list : null;
  };
  const own = fresh(iesId);
  if (own) return Promise.resolve(own);
  // The full catalog already answers a question about one IES.
  const all = iesId ? fresh("") : null;
  if (all) return Promise.resolve(all.filter((program) => program.iesId === iesId));
  const inFlight = pending.get(iesId);
  if (inFlight) return inFlight;
  const request = beneficiaryService.programs(undefined, iesId || undefined)
    .then((list) => {
      if (pending.get(iesId) === request) cache.set(iesId, { at: Date.now(), list });
      return list;
    })
    .finally(() => {
      if (pending.get(iesId) === request) pending.delete(iesId);
    });
  pending.set(iesId, request);
  return request;
}

export function invalidatePrograms(iesId?: string) {
  if (iesId === undefined) {
    cache.clear();
    pending.clear();
    return;
  }
  cache.delete(iesId);
  cache.delete("");
  pending.delete(iesId);
  pending.delete("");
}

if (typeof window !== "undefined") onSesionCambia((usuario) => { if (!usuario) invalidatePrograms(); });

/**
 * Programs of one IES (or of every visible IES with `iesId = ""`), and their names by id.
 * Pass `enabled = false` to skip the request (for example, before an IES is chosen).
 */
export function usePrograms(iesId: string, enabled = true) {
  const [state, setState] = useState<{ key: string; list: Program[]; error: string } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadPrograms(iesId).then(
      (list) => { if (active) setState({ key: iesId, list, error: "" }); },
      (cause: unknown) => {
        if (active) setState({ key: iesId, list: [], error: cause instanceof Error ? cause.message : "No se pudieron cargar los programas." });
      },
    );
    return () => { active = false; };
  }, [iesId, enabled]);

  const current = enabled && state?.key === iesId ? state : null;
  const programs = useMemo(() => current?.list ?? [], [current]);
  const loading = enabled && !current;
  const names = useMemo(() => new Map(programs.map((program) => [program.id, program.name])), [programs]);
  const programName = useCallback(
    (id: string) => names.get(id) ?? (loading ? "Cargando…" : "Programa no disponible"),
    [names, loading],
  );

  return { programs, programName, loading, error: current?.error ?? "" };
}
