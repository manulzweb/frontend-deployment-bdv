import type { ReactNode } from "react";
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import { X } from "lucide-react";

const SIZE_CLASSES = {
  md: "max-w-lg",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
} as const;

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  wide?: boolean;
  closeDisabled?: boolean;
  size?: keyof typeof SIZE_CLASSES;
  /** `brand`: navy header with the green bottom line, like the student detail drawer. */
  tone?: "default" | "brand";
  /** Blurs the page behind the backdrop. */
  blurBackdrop?: boolean;
  /** Replaces the default padding of the body, for content that lays out its own scroll and footer. */
  bodyClassName?: string;
  children: ReactNode;
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  wide = false,
  closeDisabled = false,
  size,
  tone = "default",
  blurBackdrop = false,
  bodyClassName = "p-6 sm:px-8 sm:py-6",
}: ModalProps) {
  const resolvedSize = size ?? (wide ? "3xl" : "md");
  const isBrand = tone === "brand";

  return (
    <Dialog
      open={isOpen}
      dismissible={!closeDisabled}
      closeOnOutsidePress={false}
      onOpenChange={(open) => { if (!open) onClose(); }}
    >
      <DialogBackdrop className={`bg-black/50 ${blurBackdrop ? "backdrop-blur-[3px]" : ""} transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-100 motion-reduce:transition-none`} />
      <DialogContent className={`w-[calc(100%-2rem)] gap-0 rounded-panel border-0 bg-surface p-0 text-ink shadow-xl transition-[transform,opacity] duration-150 ease-out data-starting-style:[transform:translateY(6px)] data-starting-style:opacity-0 data-ending-style:[transform:translateY(6px)] data-ending-style:opacity-0 data-ending-style:duration-100 motion-reduce:transition-none ${SIZE_CLASSES[resolvedSize]}`}>
        <div
          className={
            isBrand
              ? "flex items-start justify-between gap-4 overflow-hidden rounded-t-panel border-b-[3px] border-brand-green bg-brand-blue px-6 py-4 text-white sm:px-7"
              : "flex items-start justify-between gap-4 border-b border-line px-6 py-5 sm:px-8"
          }
        >
          <div>
            <DialogTitle className={isBrand ? "font-display text-xl leading-tight text-white" : "text-2xl leading-tight text-ink"}>
              {title}
            </DialogTitle>
            {description && (
              <DialogDescription className={isBrand ? "mt-1 text-[13px] text-[#aec7d7]" : "mt-1 text-sm text-muted"}>
                {description}
              </DialogDescription>
            )}
          </div>
          <DialogClose
            type="button"
            disabled={closeDisabled}
            aria-label="Cerrar modal"
            className={
              isBrand
                ? "shrink-0 rounded-control border border-white/25 bg-transparent p-1.5 text-white motion-safe:transition-colors disabled:opacity-50 hover:bg-white/10"
                : "shrink-0 rounded-control bg-surface border border-line/70 p-1.5 text-muted motion-safe:transition-colors disabled:opacity-50 hover:bg-primary-soft hover:text-ink"
            }
          >
            <X className="h-5 w-5" />
          </DialogClose>
        </div>
        <div className={bodyClassName}>{children}</div>
      </DialogContent>
    </Dialog>
  );
}
