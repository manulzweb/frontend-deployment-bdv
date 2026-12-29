import { useEffect, useRef, useState } from "react";
import { errorText } from "~/modules/students/utils/errors";

/**
 * A whole history: the chart needs every record, not one page. `query` identifies what is asked for (student and
 * filters); `load` may be a new function on every render. The previous records stay while the new ones load.
 */
export function useHistory<T>(query: string, load: (signal: AbortSignal) => Promise<T[]>, enabled = true) {
  const [items, setItems] = useState<T[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(load);
  latest.current = load;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    latest.current(controller.signal).then(
      (list) => {
        if (controller.signal.aborted) return;
        setItems(list);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setItems(null);
        setError(errorText(cause, "No se pudo cargar el historial."));
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [query, attempt, enabled]);

  return { items, loading, error, retry: () => setAttempt((value) => value + 1) };
}
