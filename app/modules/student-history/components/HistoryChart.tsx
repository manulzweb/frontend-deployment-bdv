import { Chart as ChartJS, LineElement, PointElement, type ChartData, type ChartOptions } from "chart.js";
import { useReducedMotion } from "motion/react";
import { Line } from "react-chartjs-2";
import { tooltipBase, useChartTheme } from "~/modules/dashboard/charts";
import { formatDateTime } from "~/modules/students/utils/format";
import { dateTicks, type HistorySeries } from "../utils/historySeries";

ChartJS.register(LineElement, PointElement);

/** Tones of the lines, checked for color blindness on the surface of each theme. The marker shapes repeat the difference. */
const LINE_COLORS = {
  light: ["#279b48", "#2a78d6", "#c26a00", "#7a55c7", "#a87900", "#c93b6b"],
  dark: ["#3a9d5a", "#3987e5", "#c98500", "#9085e9", "#a08c00", "#d55181"],
};
const MARKERS = ["circle", "rect", "triangle", "rectRot", "circle", "rect"] as const;
/** At the same radius, a square or a triangle looks smaller than a circle. */
const radius = (index: number) => (MARKERS[index % MARKERS.length] === "circle" ? 4.5 : 6);
const DAY = 86_400_000;

export interface HistoryAxis { min: number; max: number; step?: number; format?: (value: number) => string }

/** Values over time. One series needs no legend: its title is outside. The dates keep their real distance. */
export function HistoryChart({ label, series, axis, height = 170, maxDates = 3 }: {
  /** What the chart shows, for screen readers. */
  label: string;
  series: HistorySeries[];
  axis: HistoryAxis;
  height?: number;
  maxDates?: number;
}) {
  const chart = useChartTheme();
  const reduce = useReducedMotion();
  const colors = LINE_COLORS[chart.theme];
  const dates = series.flatMap(({ points }) => points.map(({ x }) => x));
  const from = Math.min(...dates);
  const to = Math.max(...dates);
  // Room for the first and last markers; one day when there is a single date.
  const margin = (to - from) * 0.05 || DAY / 2;
  const shortDate = new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    ...(to - from < 2 * DAY ? { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }
      : to - from < 300 * DAY ? { day: "numeric", month: "short" } : { month: "short", year: "numeric" }),
  });

  const data: ChartData<"line", Array<{ x: number; y: number | null }>> = {
    datasets: series.map((line, index) => ({
      label: line.label,
      data: line.points.map(({ x, y }) => ({ x, y })),
      borderColor: colors[index % colors.length],
      backgroundColor: colors[index % colors.length],
      borderWidth: 2,
      pointStyle: MARKERS[index % MARKERS.length],
      pointRadius: line.points.map(({ detail }) => (detail.length ? radius(index) : 0)),
      pointHoverRadius: line.points.map(({ detail }) => (detail.length ? radius(index) + 2 : 0)),
      pointBorderColor: chart.surface,
      pointBorderWidth: 1.5,
    })),
  };
  const options: ChartOptions<"line"> = {
    responsive: true, maintainAspectRatio: false,
    animation: reduce ? false : { duration: 450, easing: "easeOutQuart" },
    interaction: { mode: "nearest", axis: "x", intersect: false },
    scales: {
      x: {
        type: "linear", min: from - margin, max: to + margin, border: { display: false }, grid: { display: false },
        afterBuildTicks: (scale) => { scale.ticks = dateTicks(dates, maxDates).map((value) => ({ value })); },
        ticks: { autoSkip: false, maxRotation: 0, color: chart.muted, font: { ...chart.font, size: 11 }, callback: (value) => shortDate.format(Number(value)) },
      },
      y: {
        // Half a step of air keeps the markers of the extremes whole.
        min: axis.min - (axis.step ?? 0) / 4, max: axis.max + (axis.step ?? 0) / 4,
        border: { display: false }, grid: { color: chart.grid, drawTicks: false },
        ...(axis.step ? { afterBuildTicks: (scale) => {
          const count = Math.round((axis.max - axis.min) / axis.step!) + 1;
          scale.ticks = Array.from({ length: count }, (_, index) => ({ value: axis.min + index * axis.step! }));
        } } : {}),
        ticks: {
          color: chart.muted, font: { ...chart.font, size: 11 }, padding: 8, maxTicksLimit: 7,
          callback: (value) => axis.format?.(Number(value)) ?? Number(value).toLocaleString("es-CO", { maximumFractionDigits: 2 }),
        },
      },
    },
    plugins: {
      legend: {
        display: series.length > 1, position: "bottom", align: "start", onClick: () => {},
        labels: { color: chart.ink, font: chart.font, usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 14 },
      },
      tooltip: {
        ...tooltipBase(chart), backgroundColor: chart.surface,
        filter: (item) => series[item.datasetIndex].points[item.dataIndex].detail.length > 0,
        callbacks: {
          title: ([item]) => (item ? formatDateTime(new Date(Number(item.parsed.x)).toISOString()) : ""),
          label: (item) => series[item.datasetIndex].points[item.dataIndex].detail
            // A long reason must not run out of the chart; it is whole in the detail list.
            .map((line) => ` ${line.length > 44 ? `${line.slice(0, 43)}…` : line}`),
        },
      },
    },
  };
  const summary = series.map((line) => `${line.label}: ${line.points.filter(({ detail }) => detail.length).map(({ x, detail }) =>
    `${formatDateTime(new Date(x).toISOString())}, ${detail[0]}`).join("; ")}`).join(". ");
  return (
    <div className="relative min-w-0" style={{ height }}>
      <Line data={data} options={options} role="img" aria-label={`${label}. ${summary}`} />
    </div>
  );
}
