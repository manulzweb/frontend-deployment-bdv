import type { ReactNode } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { X } from "lucide-react";

const SIZE_CLASSES = {
  md: "sm:max-w-lg",
  "2xl": "sm:max-w-2xl",
  "3xl": "sm:max-w-3xl",
  "4xl": "sm:max-w-4xl",
  "5xl": "sm:max-w-5xl",
} as const;

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  wide?: boolean;
  closeDisabled?: boolean;
  size?: keyof typeof SIZE_CLASSES;
  /** @deprecated Every modal blurs the page behind it now (`.modal-backdrop`); kept so callers still compile. */
  blurBackdrop?: boolean;
  /** Lets long forms own their scrolling and sticky footer. */
  bodyClassName?: string;
  footer?: ReactNode;
  /** Keeps the title bar fixed; the body becomes a column whose children own the scroll. */
  fixedHeader?: boolean;
  /**
   * Same height whatever the content (loading, empty, unfolded sections): as tall as the screen
   * allows, up to 760px. Use with `fixedHeader`, so the content scrolls inside.
   */
  fixedHeight?: boolean;
  children: ReactNode;
}

/**
 * Layered modal surface. On small touch screens it presents as a native-feeling bottom sheet
 * (swipe down to close); elsewhere as a centered dialog that rises from slightly below.
 * It closes on an outside press, so what is typed inside must be remembered (`useRemembered`, `FormMemory`).
 */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  wide = false,
  closeDisabled = false,
  size,
  bodyClassName = "modal-body",
  footer,
  fixedHeader = false,
  fixedHeight = false,
}: ModalProps) {
  const resolvedSize = size ?? (wide ? "3xl" : "md");
  return (
    <Dialog
      open={isOpen}
      presentation="auto"
      dismissible={!closeDisabled}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogBackdrop className="modal-backdrop" />
      <DialogContent
        className={`modal-surface ${fixedHeader ? "modal-fixed" : ""} ${fixedHeight ? "h-[min(760px,calc(100dvh-48px))]" : ""} ${SIZE_CLASSES[resolvedSize]}`}
      >
        <div className="modal-head">
          <span aria-hidden className="sheet-grabber modal-grabber" />
          <div className="min-w-0">
            <DialogTitle className="text-[22px] leading-tight font-bold text-ink">
              {title}
            </DialogTitle>
            {description && (
              <DialogDescription className="mt-1 text-[15px] text-muted">
                {description}
              </DialogDescription>
            )}
          </div>
          <DialogClose
            type="button"
            disabled={closeDisabled}
            aria-label="Cerrar"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-muted transition-colors hover:text-ink disabled:opacity-50"
          >
            <X className="size-[18px]" aria-hidden />
          </DialogClose>
        </div>
        <div
          className={
            fixedHeader ? `modal-scroll ${bodyClassName}` : bodyClassName
          }
        >
          {children}
        </div>
        {footer && <div className="modal-footer">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}
