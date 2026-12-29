import { lazy, Suspense } from "react";
import { Skeleton } from "~/shared/ui/primitives";
import type { HistorySeries } from "../utils/historySeries";
import type { HistoryAxis } from "./HistoryChart";
import { panelClassName } from "./HistoryView";

// Chart.js is only downloaded when a history is opened.
export const LazyHistoryChart = lazy(() => import("./HistoryChart").then((module) => ({ default: module.HistoryChart })));

/**
 * One small chart per series, all with the same axis. Several levels share the same few values, so in a single
 * chart the lines would cover one another. An odd first chart takes the whole width.
 */
export function HistoryPanels({ series, axis }: { series: HistorySeries[]; axis: HistoryAxis }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      {series.map((line, index) => {
        const wide = index === 0 && series.length % 2 === 1;
        return (
          <section key={line.key} aria-label={line.label} className={`${panelClassName} ${wide ? "sm:col-span-2" : ""}`}>
            <h4 className="mb-2 text-[14px] font-semibold text-ink">{line.label}</h4>
            <Suspense fallback={<Skeleton className="h-[170px] w-full" />}>
              <LazyHistoryChart label={line.label} series={[line]} axis={axis} maxDates={wide ? 5 : 2} />
            </Suspense>
          </section>
        );
      })}
    </div>
  );
}
