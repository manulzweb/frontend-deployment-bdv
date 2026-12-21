export type StatusBadgeVariant = "success" | "neutral" | "warning" | "danger";

export interface StatusBadgeOption {
  label: string;
  variant: StatusBadgeVariant;
}

export type StatusBadgeMap<S extends string> = Record<S, StatusBadgeOption>;

interface StatusBadgeProps<S extends string> {
  status: S;
  options: StatusBadgeMap<S>;
}

const DOT_CLASSES: Record<StatusBadgeVariant, string> = {
  success: "bg-accent",
  neutral: "bg-faint",
  warning: "bg-warning",
  danger: "bg-danger",
};

/** Status as a colored dot and plain text: readable at a glance without a pill on every row. */
export function StatusBadge<S extends string>({ status, options }: StatusBadgeProps<S>) {
  // If the backend sends an unmapped status, show it as-is with the neutral variant.
  const option = options[status] ?? { label: "Sin información", variant: "neutral" };
  return (
    <span data-tone={option.variant} className="institutional-status inline-flex w-fit shrink-0 items-center gap-2 text-[13px] font-medium whitespace-nowrap">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${DOT_CLASSES[option.variant]}`} />
      {option.label}
    </span>
  );
}
