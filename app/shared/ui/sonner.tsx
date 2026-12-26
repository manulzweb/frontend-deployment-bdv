import { useEffect, useRef } from "react";
import { CircleCheck, CircleX, Info, LoaderCircle, TriangleAlert } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useResolvedTheme } from "~/shared/theme/appearance";

type PopoverElement = HTMLDivElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

/**
 * Renders Sonner inside a manual popover host so notifications sit in the
 * browser Top Layer above ui-sdk dialogs, drawers and backdrops.
 */
export function Toaster(props: ToasterProps) {
  const theme = useResolvedTheme();
  const hostRef = useRef<PopoverElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof host.showPopover !== "function") return;

    const promote = () => {
      try {
        if (host.matches(":popover-open")) host.hidePopover?.();
        host.showPopover?.();
      } catch {
        // Ignore transient states while detached or during navigation.
      }
    };

    const promoteIfToasts = () => {
      if (host.querySelector("[data-sonner-toast]")) promote();
    };

    promote();

    // Keep the toast layer on top whenever a modal/popover opens later in the Top Layer.
    const modalObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.target instanceof Node && (record.target === host || host.contains(record.target))) {
          continue;
        }
        if (record.type === "attributes" && record.target instanceof Element) {
          if (record.target.hasAttribute("data-open") || record.target.hasAttribute("open")) {
            promoteIfToasts();
            return;
          }
        }
        if (record.type === "childList" && record.addedNodes.length > 0) {
          for (const node of record.addedNodes) {
            if (node instanceof Element && (node.matches("[popover], dialog, [data-slot$='-content']") || node.querySelector("[popover], dialog"))) {
              promoteIfToasts();
              return;
            }
          }
        }
      }
    });

    // Also re-promote whenever a new toast appears while a modal is already open.
    const toastObserver = new MutationObserver(() => {
      promoteIfToasts();
    });

    modalObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-open", "open"],
    });
    toastObserver.observe(host, { subtree: true, childList: true });

    return () => {
      modalObserver.disconnect();
      toastObserver.disconnect();
      try {
        if (host.matches(":popover-open")) host.hidePopover?.();
      } catch {
        // Already closed or detached.
      }
    };
  }, []);

  return (
    <div ref={hostRef} popover="manual" className="toaster-layer">
      <Sonner
        theme={theme}
        className="toaster group"
        closeButton
        icons={{
          success: <CircleCheck size={20} strokeWidth={1.85} aria-hidden />,
          info: <Info size={20} strokeWidth={1.85} aria-hidden />,
          warning: <TriangleAlert size={20} strokeWidth={1.85} aria-hidden />,
          error: <CircleX size={20} strokeWidth={1.85} aria-hidden />,
          loading: <LoaderCircle size={20} strokeWidth={1.85} className="animate-spin" aria-hidden />,
        }}
        toastOptions={{ closeButtonAriaLabel: "Cerrar notificación" }}
        {...props}
      />
    </div>
  );
}
