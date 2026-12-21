import { motion } from "motion/react";
import { duration, easeOut } from "~/shared/motion";
import { formatNumber } from "../utils/labels";

const SEGMENT_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-7)"];

/**
 * Live sum of weights: one segment per component, animated as weights change.
 * Green at exactly 100 %, amber below, red above.
 */
export function WeightBar({ items }: { items: Array<{ key: string; name: string; weight: number }> }) {
  const total = Math.round(items.reduce((sum, item) => sum + item.weight, 0) * 100) / 100;
  const scale = Math.max(total, 100);
  const state = total === 100 ? "ok" : total < 100 ? "under" : "over";
  const message = state === "ok"
    ? "Los pesos suman 100 %."
    : state === "under"
      ? `Faltan ${formatNumber(100 - total)} % para llegar a 100 %.`
      : `Sobran ${formatNumber(total - 100)} %; reduce algún peso.`;

  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-semibold text-muted">Suma de pesos</span>
        <span className={`tnum text-[20px] font-bold ${state === "ok" ? "text-secondary" : state === "under" ? "text-warning" : "text-danger"}`}>
          {formatNumber(total)} %
        </span>
      </div>
      <div className="relative flex h-3 overflow-hidden rounded-full bg-primary-soft" aria-hidden>
        {items.map((item, index) => (
          <motion.span key={item.key} title={item.name}
            className="h-full first:rounded-l-full"
            style={{ background: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }}
            initial={false}
            animate={{ width: `${(Math.max(item.weight, 0) / scale) * 100}%` }}
            transition={{ duration: duration.medium, ease: easeOut }} />
        ))}
        {state === "over" && (
          <span className="absolute inset-y-0 w-0.5 bg-ink ring-2 ring-surface" style={{ left: `${(100 / scale) * 100}%` }} />
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        {items.map((item, index) => (
          <li key={item.key} className="inline-flex min-w-0 items-center gap-1.5 wrap-anywhere">
            <span aria-hidden className="size-2 rounded-full" style={{ background: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }} />
            {item.name || `Componente ${index + 1}`} <span className="tnum">{formatNumber(item.weight)} %</span>
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className={`text-[14px] ${state === "ok" ? "text-secondary" : state === "under" ? "text-warning" : "text-danger"}`}>
        {message}
      </p>
    </div>
  );
}
