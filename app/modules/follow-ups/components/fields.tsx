import type { ChangeEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { withDecimalComma } from "../utils/tracking";

export const cardClassName = "rounded-xl border border-line bg-surface p-4";

/** Label, control, hint and error, with the ids that link them for screen readers. */
export function FormField({ id, label, required, hint, error, children, className }: {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  /** Receives the attributes for the control: `id`, `aria-invalid`, `aria-describedby`. */
  children: (control: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
  className?: string;
}) {
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span aria-hidden className="text-danger"> *</span>}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": described })}
      {hint && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field-error">{error}</p>}
    </div>
  );
}

/** Value of a decimal field with its dot turned into a comma as it is typed, keeping the caret in place. */
export function decimalInput({ target }: ChangeEvent<HTMLInputElement>): string {
  const value = withDecimalComma(target.value);
  if (value !== target.value) {
    const caret = target.selectionStart;
    target.value = value;
    target.setSelectionRange(caret, caret);
  }
  return value;
}

/** Panels stay mounted to keep what was typed: only the visible one shows its actions, in the modal footer. */
export interface PanelActions {
  active: boolean;
  /** The fixed footer of the modal, outside the scroll. */
  actionsSlot?: HTMLElement | null;
}

export function FooterActions({ active, actionsSlot, children }: PanelActions & { children: ReactNode }) {
  if (!active) return null;
  const actions = <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{children}</div>;
  return actionsSlot ? createPortal(actions, actionsSlot) : actions;
}

/** Message under a form: the server's error, or a confirmation. */
export function FormMessage({ error, notice }: { error?: string | null; notice?: string | null }) {
  if (error) {
    return <p role="alert" className="rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-3 py-2 text-[13px] text-risk-high">{error}</p>;
  }
  if (notice) {
    return <p role="status" className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] text-ink">{notice}</p>;
  }
  return null;
}

/** Non-blocking alerts returned by the backend after saving (sharp grade drop, low attendance). */
export function WarningList({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <div role="status" className="rounded-[10px] border border-risk-mod/40 bg-risk-mod/10 px-3 py-2 text-[13px] text-ink">
      <p className="font-semibold">Alertas del sistema</p>
      <ul className="mt-1 list-disc pl-5">
        {warnings.map((warning) => <li key={warning}>{warning}</li>)}
      </ul>
    </div>
  );
}

export const errorText = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);
