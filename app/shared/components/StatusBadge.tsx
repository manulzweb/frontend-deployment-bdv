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

const VARIANT_CLASSES: Record<StatusBadgeVariant, string> = {
  success: "bg-secondary-soft text-success-ink border-secondary/20",
  neutral: "bg-primary-soft text-muted border-line",
  warning: "bg-risk-mod/10 text-warning-ink border-risk-mod/30",
  danger: "bg-risk-high/10 text-danger-ink border-risk-high/30",
};

export function StatusBadge<S extends string>({
  status,
  options,
}: StatusBadgeProps<S>) {
  // If the backend sends an unmapped status, show it as-is with the neutral variant.
  const option = options[status] ?? { label: status, variant: "neutral" };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[option.variant]}`}
    >
      {option.label}
    </span>
  );
}
