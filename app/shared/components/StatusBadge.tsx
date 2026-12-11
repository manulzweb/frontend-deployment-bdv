import type { InstitutionStatus } from "~/modules/institutions/types/institution.types";

interface StatusBadgeProps {
  status: InstitutionStatus;
}

const STATUS_CONFIG: Record<
  InstitutionStatus,
  { label: string; className: string }
> = {
  ACTIVE: {
    label: "Activa",
    className: "bg-secondary-soft text-secondary border-secondary/20",
  },
  DRAFT: {
    label: "Borrador",
    className: "bg-primary-soft text-muted border-line",
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.DRAFT;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${config.className}`}
    >
      {config.label}
    </span>
  );
}
