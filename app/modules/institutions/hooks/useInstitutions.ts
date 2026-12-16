import { useCallback, useEffect, useMemo, useState } from "react";
import { institutionService } from "../services/institutionService";
import type { Institution } from "../types/institution.types";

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
    institutionService.getAll().then(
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
