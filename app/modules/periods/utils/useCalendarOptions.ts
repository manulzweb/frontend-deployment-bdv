import { useEffect, useState } from "react";
import { gradingService } from "~/modules/grading/services/gradingService";
import type { GradingModel } from "~/modules/grading/types/grading.types";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";

export function useCalendarOptions(enabled: boolean) {
  const { institutions, nameOf, error } = useInstitutions(enabled);
  const [models, setModels] = useState<GradingModel[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    gradingService.listAllModels().then(
      rows => { if (!cancelled) setModels(rows.filter(m => m.modelType === "CUTOFFS")); },
      () => { if (!cancelled) setFailed(true); },
    );
    return () => { cancelled = true; };
  }, [enabled]);
  return { institutions, nameOf, models, failed: failed || Boolean(error) };
}
