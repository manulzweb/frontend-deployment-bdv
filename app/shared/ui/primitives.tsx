import { motion, useReducedMotion } from "motion/react";
import { Search, X } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { duration, easeOut, press, spring } from "~/shared/motion";

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

/** Translucent material for navigation and floating controls. Data surfaces use `Surface`. */
export function GlassPanel({ className, strong, ...props }: ComponentProps<"div"> & { strong?: boolean }) {
  return <div {...props} className={cx("glass", strong && "glass-strong", className)} />;
}

export function Surface({ className, ...props }: ComponentProps<"section">) {
  return <section {...props} className={cx("surface", className)} />;
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "accent" | "danger";
/** Pressable with the shared motion tokens (hover 1.015, tap 0.975). */
export function Button({ variant = "primary", className, children, ...props }:
  Omit<ComponentProps<typeof motion.button>, "children"> & { variant?: ButtonVariant; children?: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      {...(reduce || props.disabled ? {} : press)}
      transition={spring}
      {...props}
      className={cx("btn", `btn-${variant}`, className)}
    >
      {children}
    </motion.button>
  );
}

/** Large title block: page title, context line and one primary action. */
export function PageHeader({ title, subtitle, eyebrow, actions }: {
  title: string; subtitle?: ReactNode; eyebrow?: ReactNode; actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-2">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[13px] font-semibold text-muted">{eyebrow}</p>}
        <h1 data-page-title className="text-[30px] leading-[1.1] sm:text-[36px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-[62ch] text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto max-sm:[&>:is(a,button)]:flex-auto max-sm:[&>:is(a,button)]:justify-center max-sm:[&>:is(a,button)]:px-2">
          {actions}
        </div>
      )}
    </header>
  );
}

/** iOS segmented control with a spring-driven selection thumb. */
export function SegmentedControl<T extends string>({ value, options, onChange, label, size = "md" }: {
  value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (value: T) => void; label: string; size?: "sm" | "md";
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label}
      className={cx("relative inline-grid w-full grid-flow-col auto-cols-fr rounded-[14px] bg-primary-soft p-[3px]",
        // The height goes on the row: a min-height here lets a scrolling grid shrink the track below its buttons.
        size === "sm" ? "auto-rows-[minmax(30px,auto)]" : "auto-rows-[minmax(38px,auto)]")}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button key={option.value} type="button" role="radio" aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cx("relative z-0 rounded-[11px] px-3 text-[14px] font-semibold transition-colors duration-150",
              selected ? "text-ink" : "text-muted")}>
            {selected && (
              <motion.span layoutId={`seg-${id}`} transition={spring}
                className="absolute inset-0 -z-10 rounded-[11px] bg-surface shadow-[0_1px_3px_rgb(20_35_52/.12),0_0_0_.5px_rgb(20_35_52/.06)] dark:bg-surface-2" />
            )}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder = "Buscar", label, className, ...rest }:
  Omit<ComponentProps<"input">, "onChange" | "value"> & { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className={cx("relative flex min-w-0 items-center", className)}>
      <Search size={18} aria-hidden className="pointer-events-none absolute left-3.5 text-faint" />
      <input {...rest} type="search" aria-label={label} value={value} placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="input pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden" />
      {value && (
        <button type="button" aria-label="Borrar búsqueda" onClick={() => onChange("")}
          className="absolute right-1 grid size-10 place-items-center rounded-full text-faint hover:text-ink">
          <X size={16} aria-hidden />
        </button>
      )}
    </label>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx("skeleton block", className)} />;
}

export function EmptyState({ icon, title, description, action }: {
  icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <span className="mb-4 grid size-14 place-items-center rounded-[18px] bg-primary-soft text-muted">{icon}</span>}
      <p className="text-[17px] font-semibold text-ink">{title}</p>
      {description && <p className="mt-1.5 max-w-[42ch] text-[15px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Recoverable error: says what failed and offers the retry. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-danger-soft px-4 py-3 text-[15px] text-danger">
      <span>{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="btn btn-ghost min-h-10 px-3 text-danger">Reintentar</button>}
    </div>
  );
}

/** One figure, its label and an optional context line. Numbers are tabular. */
export function MetricCard({ label, value, detail, tone = "default", onClick, loading }: {
  label: string; value: ReactNode; detail?: ReactNode; tone?: "default" | "accent" | "warning"; onClick?: () => void; loading?: boolean;
}) {
  const body = (
    <>
      <span className="text-[14px] font-semibold text-muted">{label}</span>
      {loading ? <Skeleton className="mt-2 h-9 w-20" /> : (
        <span className={cx("tnum mt-1 block text-[34px] leading-none font-bold tracking-tight",
          tone === "accent" && "text-secondary", tone === "warning" && "text-warning")}>{value}</span>
      )}
      {detail && <span className="mt-2 block text-[13px] text-muted">{detail}</span>}
    </>
  );
  const className = "flex min-h-[118px] w-full flex-col items-start rounded-[22px] bg-surface p-5 text-left shadow-[0_0_0_1px_var(--line)]";
  return onClick
    ? <motion.button type="button" onClick={onClick} {...press} transition={spring} className={cx(className, "press")}>{body}</motion.button>
    : <div className={className}>{body}</div>;
}

export function ChartCard({ title, description, action, children, className }: {
  title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={cx("surface flex min-w-0 flex-col p-5 sm:p-6", className)}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px]">{title}</h2>
          {description && <p className="mt-1 text-[14px] text-muted">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 rounded-[22px] bg-surface p-5 shadow-[0_0_0_1px_var(--line)] sm:p-6">
      <legend className="contents">
        <span className="block text-[17px] font-bold text-ink">{title}</span>
      </legend>
      {description && <p className="-mt-2 text-[14px] text-muted">{description}</p>}
      {children}
    </fieldset>
  );
}

/** Horizontal progress for multi-step flows; completed steps can be revisited. */
export function Stepper({ steps, current, onSelect }: {
  steps: readonly string[]; current: number; onSelect?: (index: number) => void;
}) {
  return (
    <nav aria-label="Progreso" className="w-full">
      <p className="mb-2 text-[13px] font-semibold text-muted xl:hidden">
        Paso {current + 1} de {steps.length} · <span className="text-ink">{steps[current]}</span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-primary-soft sm:hidden">
        <motion.div className="h-full rounded-full bg-accent" initial={false}
          animate={{ width: `${((current + 1) / steps.length) * 100}%` }} transition={{ duration: duration.medium, ease: easeOut }} />
      </div>
      <ol className="hidden gap-1.5 sm:flex xl:gap-1">
        {steps.map((step, index) => {
          const state = index < current ? "done" : index === current ? "current" : "todo";
          return (
            <li key={step} className="min-w-0 flex-1">
              <button type="button" disabled={!onSelect || index > current} onClick={() => onSelect?.(index)}
                aria-current={state === "current" ? "step" : undefined}
                className="group flex w-full flex-col items-start gap-2 rounded-[12px] px-1 py-1 text-left disabled:cursor-default">
                <span className={cx("h-1.5 w-full rounded-full transition-colors duration-200",
                  state === "todo" ? "bg-primary-soft" : "bg-accent")} />
                <span className={cx("sr-only xl:not-sr-only xl:block xl:w-full xl:truncate text-[13px] font-semibold", state === "current" ? "text-ink" : "text-muted")}>
                  {index + 1}. {step}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Small colored dot + label: readable status without a pill per row. */
export function StatusDot({ tone, children }: { tone: "success" | "neutral" | "warning" | "danger" | "info"; children: ReactNode }) {
  const color = { success: "bg-accent", neutral: "bg-faint", warning: "bg-warning", danger: "bg-danger", info: "bg-secondary" }[tone];
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-[14px] font-medium text-ink">
      <span aria-hidden className={cx("size-2 shrink-0 rounded-full", color)} />{children}
    </span>
  );
}

export function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

/** Initial-based avatar with a stable hue per name (Contacts). */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const hues = ["var(--tone-forest)", "var(--tone-blue)", "var(--tone-teal)", "var(--tone-indigo)", "var(--tone-amber)"];
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  const color = hues[Math.abs(hash) % hues.length];
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, color, background: `color-mix(in srgb, ${color} 12%, var(--surface))`, border: `1px solid color-mix(in srgb, ${color} 25%, var(--surface))` }}>
      {initialsOf(name)}
    </span>
  );
}
