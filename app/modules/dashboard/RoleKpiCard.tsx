import type { LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { CalculationHelp } from "./CalculationHelp";

export interface RoleKpiProps {
  icon: LucideIcon;
  title: string;
  help?: string;
  value: string | null;
  detail: string;
  badge?: string;
  tone: "green" | "mint" | "red" | "yellow";
  loading?: boolean;
  to?: string;
}

/** Tarjeta KPI adaptable en grillas 1/2/4 columnas, reutilizando los tonos oficiales de dashboard. */
export function RoleKpiCard({
  icon: Icon,
  title,
  help,
  value,
  detail,
  badge,
  tone,
  loading = false,
  to,
}: RoleKpiProps) {
  return (
    <article
      className={`relative flex min-w-0 flex-col justify-between gap-3 rounded-[16px] border border-line bg-surface p-4 text-left shadow-[0_2px_4px_rgb(20_35_52/.03)] ${to ? "press transition-transform" : ""}`}
    >
      <div className="dashboard-kpi-top">
        <span className={`dashboard-kpi-icon dashboard-tone-${tone}`}>
          <Icon size={19} aria-hidden />
        </span>
        {badge && <span className={`dashboard-kpi-badge dashboard-badge-${tone}`}>{badge}</span>}
      </div>
      <div className="grid min-w-0 gap-1">
        <div className="flex items-center gap-1 text-[13px] font-semibold leading-[18px] text-ink">
          {to ? (
            <Link to={to} className="text-left after:absolute after:inset-0 after:rounded-[16px] hover:underline">
              {title}
            </Link>
          ) : (
            <span>{title}</span>
          )}
          {help && <CalculationHelp title={title} description={help} />}
        </div>
        <strong
          data-empty={value == null}
          className="tnum text-[28px] leading-[1.2] font-bold text-ink data-[empty=true]:text-[15px] data-[empty=true]:font-medium data-[empty=true]:text-muted"
        >
          {loading ? "…" : value ?? "Sin datos"}
        </strong>
        <small className="text-[12px] leading-4 text-muted">{detail}</small>
      </div>
    </article>
  );
}
