import { useEffect, useRef, type RefObject } from "react";
import { useBlocker } from "react-router";
import { ConfirmationDialog } from "~/shared/ui/Sheet";

/**
 * Stops in-app navigation (and tab close) while `when` is true, asking before discarding changes.
 * `when` is read at navigation time, so saving and then navigating in the same handler is not blocked
 * as long as the caller clears it through `allowNextRef` first.
 */
export function UnsavedChangesGuard({ when, allowNextRef }: { when: boolean; allowNextRef?: RefObject<boolean> }) {
  const whenRef = useRef(when);
  whenRef.current = when;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (allowNextRef?.current) { allowNextRef.current = false; return false; }
    return whenRef.current && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search);
  });
  const proceeded = useRef(false);

  useEffect(() => {
    if (!when) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [when]);

  return (
    <ConfirmationDialog
      open={blocker.state === "blocked"}
      onOpenChange={(open) => {
        if (open) return;
        if (proceeded.current) { proceeded.current = false; return; }
        if (blocker.state === "blocked") blocker.reset();
      }}
      title="¿Salir sin guardar?"
      description="Los cambios de este modelo se perderán. Puedes quedarte y guardarlos como borrador."
      confirmLabel="Salir sin guardar"
      tone="danger"
      onConfirm={() => {
        proceeded.current = true;
        if (blocker.state === "blocked") blocker.proceed();
      }}
    />
  );
}
