import { useEffect, useRef, useState } from "react";
import { studentService } from "~/modules/students/services/studentService";
import type { Student } from "~/modules/students/types/student.types";

/** The API rate-limits bursts, so beneficiaries are requested a few at a time. */
const BATCH_SIZE = 4;

export type BeneficiaryLookup = ReadonlyMap<string, Student | null>;

/**
 * Beneficiaries of the listed plans by id; a plan only carries `beneficiaryId`. Each one is
 * requested once while the page is open. `preloaded` seeds the cache when a list already has them.
 * `null` means it could not be loaded.
 */
export function useBeneficiaries(ids: string[], preloaded?: Student[]): BeneficiaryLookup {
  const known = useRef(new Map<string, Student | null>());
  const [lookup, setLookup] = useState<BeneficiaryLookup>(new Map());

  useEffect(() => {
    if (preloaded?.length) {
      for (const student of preloaded) known.current.set(student.id, student);
      setLookup(new Map(known.current));
    }
    const missing = [...new Set(ids)].filter((id) => !known.current.get(id));
    if (missing.length === 0) return;
    const controller = new AbortController();
    void (async () => {
      for (let i = 0; i < missing.length; i += BATCH_SIZE) {
        await Promise.all(missing.slice(i, i + BATCH_SIZE).map(async (id) => {
          const student = await studentService.getById(id, controller.signal).catch(() => null);
          if (!controller.signal.aborted) known.current.set(id, student);
        }));
        if (controller.signal.aborted) return;
        setLookup(new Map(known.current));
      }
    })();
    return () => controller.abort();
  }, [ids, preloaded]);

  return lookup;
}
