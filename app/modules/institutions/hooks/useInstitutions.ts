import { useCallback, useEffect, useMemo, useState } from "react";
import { institutionService } from "../services/institutionService";
import type { Institution } from "../types/institution.types";

/** IES visible to the user, and their names by id, so views never show a raw id. */
export function useInstitutions(enabled = true) {
  const [institutions, setInstitutions] = useState<Institution[]>([]);

  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    institutionService.getAll().then(
      (list) => { if (active) setInstitutions(list); },
      (cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudieron cargar las instituciones.");
      },
    );
    return () => { active = false; };
  }, [enabled]);

  const names = useMemo(() => new Map(institutions.map((ies) => [ies.id, ies.name])), [institutions]);
  const nameOf = useCallback((id: string | null | undefined) => (id ? names.get(id) || "IES no disponible" : "—"), [names]);

  return { institutions, nameOf, error };
}
