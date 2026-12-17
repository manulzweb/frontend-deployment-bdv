import { useRef } from "react";

export function useSingleSubmission() {
  const pending = useRef<Promise<void> | null>(null);
  return (submit: () => Promise<void>) => {
    pending.current ??= Promise.resolve().then(submit).finally(() => { pending.current = null; });
    return pending.current;
  };
}
