import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

const SIZE_CLASSES = {
  md: "max-w-lg",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
} as const;

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  wide?: boolean;
  closeDisabled?: boolean;
  size?: keyof typeof SIZE_CLASSES;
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
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);

  if (!isOpen) return null;

  const resolvedSize = size ?? (wide ? "3xl" : "md");

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!closeDisabled) onClose();
      }}
      className={`fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-panel bg-surface text-ink shadow-xl backdrop:bg-black/50 ${SIZE_CLASSES[resolvedSize]}`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5 sm:px-8">
        <div>
          <h2 id={titleId} className="text-2xl leading-tight text-ink">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1 text-sm text-muted">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={closeDisabled}
          onClick={onClose}
          aria-label="Cerrar modal"
          className="shrink-0 rounded-[var(--radius-control)] border border-line/70 p-1.5 text-muted motion-safe:transition-colors disabled:opacity-50 hover:bg-primary-soft hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="p-6 sm:px-8 sm:py-6">{children}</div>
    </dialog>
  );
}
