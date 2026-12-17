import { useId, type ComponentProps, type ReactNode, type Ref } from "react";
import { motion } from "motion/react";
import { spring } from "~/shared/motion";

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

/** Label, control, hint and inline error; the control receives the ids it must reference. */
export function Field({ label, hint, error, className, children }: {
  label: ReactNode; hint?: ReactNode; error?: string; className?: string;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cx("min-w-0", className)}>
      <label htmlFor={id} className="field-label">{label}</label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? <p id={errorId} className="field-error" role="alert">{error}</p>
        : hint ? <p id={hintId} className="field-hint">{hint}</p> : null}
    </div>
  );
}

/** Text input that accepts decimal numbers with comma or dot. */
export function NumberInput({ suffix, invalid, className, ...props }:
  Omit<ComponentProps<"input">, "type"> & { suffix?: string; invalid?: boolean }) {
  return (
    <div className="relative">
      <input {...props} type="text" inputMode="decimal" autoComplete="off" aria-invalid={invalid || undefined}
        className={cx("input tnum", suffix && "pr-10", className)} />
      {suffix && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center text-[15px] text-muted">{suffix}</span>}
    </div>
  );
}

/** iOS-style switch with a 44 px touch row. */
export function Toggle({ checked, onChange, label, description, disabled }: {
  checked: boolean; onChange: (checked: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div className="min-w-0">
        <span id={`${id}-label`} className="block text-[16px] font-medium text-ink">{label}</span>
        {description && <span id={`${id}-desc`} className="mt-0.5 block text-[14px] text-muted">{description}</span>}
      </div>
      <button type="button" role="switch" aria-checked={checked} disabled={disabled}
        aria-labelledby={`${id}-label`} aria-describedby={description ? `${id}-desc` : undefined}
        onClick={() => onChange(!checked)}
        className={cx("relative inline-flex h-7 w-14 shrink-0 items-center rounded-full p-1 transition-colors duration-200 disabled:opacity-45",
          checked ? "bg-accent" : "bg-[color-mix(in_srgb,var(--ink)_16%,transparent)]")}>
        <motion.span aria-hidden layout transition={spring}
          className={cx("block size-5 rounded-full bg-surface dark:bg-ink shadow-[0_2px_6px_rgb(0_0_0/.18)]", checked && "ml-auto")} />
      </button>
    </div>
  );
}

export function Select({ invalid, className, children, ...props }: ComponentProps<"select"> & { invalid?: boolean }) {
  return (
    <select {...props} aria-invalid={invalid || undefined} className={cx("input appearance-auto", className)}>
      {children}
    </select>
  );
}

/** Group with a quiet heading, used to separate blocks inside one surface. */
export function Block({ title, description, action, children, headingRef }: {
  headingRef?: Ref<HTMLHeadingElement>;
  title: string; description?: ReactNode; action?: ReactNode; children: ReactNode;
}) {
  return (
    <section className="grid gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="scroll-mt-28 text-[17px] font-bold text-ink">{title}</h3>
          {description && <p className="mt-1 text-[14px] text-muted">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
