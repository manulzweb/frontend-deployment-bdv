import type { ReactNode } from "react";
import { toast as sonner } from "sonner";

const variants = {
  success: { icon: "✓", label: "Éxito" },
  danger: { icon: "!", label: "Error" },
  warning: { icon: "!", label: "Advertencia" },
  info: { icon: "i", label: "Información" },
};

export type ToastVariant = keyof typeof variants;

interface ToastOptions {
  description?: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
}

interface BecasToastProps extends ToastOptions {
  title: ReactNode;
  variant: ToastVariant;
  onClose: () => void;
}

export function BecasToast({ title, variant, description, action, onClose }: BecasToastProps) {
  const { icon, label } = variants[variant];
  return (
    <div className="becas-toast relative flex items-start gap-3 overflow-hidden rounded-3xl p-4" data-variant={variant}>
      <span aria-hidden="true" className="becas-toast-icon grid size-7 shrink-0 place-items-center rounded-full text-lg font-semibold">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 [overflow-wrap:anywhere]">
        <div className="text-base font-semibold leading-5"><span className="sr-only">{label}: </span>{title}</div>
        {description && <p className="text-xs font-medium leading-5 text-[color:var(--toast-muted)]">{description}</p>}
        {action && (
          <button type="button" className="py-1 text-sm font-semibold underline-offset-4 hover:underline focus-visible:underline"
            onClick={() => { onClose(); action.onClick(); }}>
            {action.label}
          </button>
        )}
      </div>
      <button type="button" aria-label="Cerrar notificación" onClick={onClose}
        className="grid size-7 shrink-0 place-items-center rounded-lg text-xl leading-none text-[color:var(--toast-muted)] hover:bg-primary-soft hover:text-ink">
        ×
      </button>
    </div>
  );
}

// Keep submission errors inside the dialog's focus boundary until dismissed.
export function FormToast({ message, onClose }: { message: ReactNode; onClose: () => void }) {
  return (
    <div role="alert">
      <BecasToast variant="danger" title={message} onClose={onClose} />
    </div>
  );
}

function notify(variant: ToastVariant) {
  return (title: string, { duration, ...content }: ToastOptions = {}) =>
    sonner.custom((id) => (
      <BecasToast {...content} title={title} variant={variant} onClose={() => sonner.dismiss(id)} />
    ), { duration: duration ?? (content.action || content.description || variant === "danger" ? 8000 : 4000) });
}

export const toast = {
  success: notify("success"),
  error: notify("danger"),
  warning: notify("warning"),
  info: notify("info"),
};
