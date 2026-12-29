import { useCallback, useEffect, useState } from "react";
import { ZodError } from "zod";
import { errorText } from "~/modules/students/utils/errors";

type Result<T> = { load: unknown; version: number; data?: T; error?: string };

/**
 * Loads data and reloads it when `load` changes (memoize it). The previous answer is dropped at
 * once, so the data of one filter is never shown under another.
 */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, fallback: string) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<Result<T>>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    load(signal).then(
      (data) => { if (!signal.aborted) setResult({ load, version, data }); },
      (error: unknown) => { if (!signal.aborted) setResult({ load, version, error: error instanceof ZodError ? fallback : errorText(error, fallback) }); },
    );
    return () => controller.abort();
  }, [load, version, fallback]);
  const retry = useCallback(() => setVersion((value) => value + 1), []);
  const current = result?.load === load && result.version === version ? result : undefined;
  return { data: current?.data, error: current?.error, loading: !current, retry };
}
