import { useEffect, useState } from "react";
import { isActivePlan } from "../constants/status";
import { planService } from "../services/planService";

/**
 * Whether the beneficiary already has a plan in review or approved, in any period. If the request
 * fails it does not block: the backend still rejects plans whose dates overlap.
 */
export function useActivePlan(beneficiaryId: string): { checking: boolean; hasActivePlan: boolean } {
  const [result, setResult] = useState({ beneficiaryId: "", active: false });

  useEffect(() => {
    if (!beneficiaryId) return;
    const controller = new AbortController();
    const finish = (active: boolean) => { if (!controller.signal.aborted) setResult({ beneficiaryId, active }); };
    planService.all({ beneficiaryId }, controller.signal).then((plans) => finish(plans.some(isActivePlan)), () => finish(false));
    return () => controller.abort();
  }, [beneficiaryId]);

  const checked = result.beneficiaryId === beneficiaryId;
  return { checking: !!beneficiaryId && !checked, hasActivePlan: !!beneficiaryId && checked && result.active };
}
