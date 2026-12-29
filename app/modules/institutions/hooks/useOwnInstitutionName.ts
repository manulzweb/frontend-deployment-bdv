import { useEffect, useState } from "react";
import { institutionService } from "../services/institutionService";

/** Name of the user's own IES, for who may not list institutions (the student). */
export function useOwnInstitutionName(enabled: boolean): string {
  const [name, setName] = useState("Cargando…");
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    institutionService.getMine().then(
      (ies) => { if (active) setName(ies.name); },
      () => { if (active) setName("—"); },
    );
    return () => { active = false; };
  }, [enabled]);
  return name;
}
