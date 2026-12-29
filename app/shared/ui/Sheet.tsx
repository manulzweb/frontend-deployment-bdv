import { forgetDraft } from "../draftMemory";
import { toast } from "sonner";
import { useRef, useState, type ReactNode } from "react";
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import { X } from "lucide-react";

/** Bottom sheet on every screen size (filters, account, quick pickers). Swipe down to close. */
export function BottomSheet({ open, onOpenChange, title, description, children, footer, wide = false }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} presentation="auto">
      <DialogBackdrop className="modal-backdrop" />
      <DialogContent className={`modal-surface ${wide ? "sm:max-w-3xl" : "sm:max-w-md"}`}>
        <div className="modal-head">
          <span aria-hidden className="sheet-grabber modal-grabber" />
          <div className="min-w-0">
            <DialogTitle className="text-[20px] font-bold text-ink">{title}</DialogTitle>
            {description && <DialogDescription className="mt-1 text-[14px] text-muted">{description}</DialogDescription>}
          </div>
          <DialogClose aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-muted hover:text-ink">
            <X className="size-[18px]" aria-hidden />
          </DialogClose>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

const CONFIRM_SIZE_CLASSES = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
} as const;

/**
 * Confirmation for sensitive actions. The confirm button shows progress, blocks double submits
 * and the dialog stays open with the server's error if the action fails.
 */
export function ConfirmationDialog({ open, onOpenChange, title, description, confirmLabel, tone = "primary", size = "sm", confirmDisabled = false, memoryKey, onConfirm, children }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: ReactNode;
  confirmLabel: string; tone?: "primary" | "danger"; size?: keyof typeof CONFIRM_SIZE_CLASSES;
  /** Keeps the confirm button off until the fields in `children` are valid. */
  confirmDisabled?: boolean;
  /** Remembered fields in `children` (`useRemembered`): forgotten once confirmed or on "Cancelar", kept on an outside press. */
  memoryKey?: string;
  onConfirm: () => Promise<void> | void; children?: ReactNode;
}) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) { onOpenChange(next); } }} presentation="auto">
      <DialogBackdrop className="modal-backdrop" />
      <DialogContent className={`modal-surface ${CONFIRM_SIZE_CLASSES[size]}`}>
        <div className="modal-body pt-6 text-center sm:text-left">
          <span aria-hidden className="sheet-grabber modal-grabber mb-3" />
          <DialogTitle className="text-[20px] font-bold text-ink">{title}</DialogTitle>
          {description && <DialogDescription className="mt-2 text-[15px] text-muted">{description}</DialogDescription>}
          {children && <div className="mt-4 text-left">{children}</div>}
          <div className="mt-6 grid gap-2 sm:flex sm:flex-row-reverse">
            <button type="button" disabled={busy || confirmDisabled} className={`btn ${tone === "danger" ? "btn-danger" : "btn-primary"} w-full sm:w-auto`}
              onClick={async () => {
                if (submitting.current) return;
                submitting.current = true;
                setBusy(true);
                try { await onConfirm(); if (memoryKey) forgetDraft(memoryKey); onOpenChange(false); }
                catch (cause) { toast.error(cause instanceof Error ? cause.message : "No se pudo completar la acción."); }
                finally { submitting.current = false; setBusy(false); }
              }}>
              {busy ? "Procesando…" : confirmLabel}
            </button>
            <DialogClose disabled={busy} onClick={() => { if (memoryKey) forgetDraft(memoryKey); }} className="btn btn-secondary w-full sm:w-auto">Cancelar</DialogClose>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
