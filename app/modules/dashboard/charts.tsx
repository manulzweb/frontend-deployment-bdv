import { useMemo } from "react";
import {
  ArcElement, BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip,
  type ChartData, type ChartOptions, type TooltipItem,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { useReducedMotion } from "motion/react";
import { useResolvedTheme } from "~/shared/theme/appearance";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const nf = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

/** Chart colors come from the CSS tokens, so both themes keep accessible palettes. */
export function useChartTheme() {
  const theme = useResolvedTheme();
  return useMemo(() => {
    const style = typeof window === "undefined" ? null : getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => style?.getPropertyValue(name).trim() || fallback;
    return {
      theme,
      color: (name: string) => token(name, "#142334"),
      ink: token("--ink", "#142334"),
      muted: token("--muted", "#586979"),
      grid: token("--chart-grid", "rgba(20,35,52,.07)"),
      surface: token("--surface", "#ffffff"),
      font: { family: '"Volkswagen Serial", Arial, sans-serif' },
    };
  }, [theme]);
}

export function tooltipBase(chart: ReturnType<typeof useChartTheme>) {
  return {
    backgroundColor: chart.theme === "dark" ? "rgba(23,41,59,.96)" : "rgba(255,255,255,.96)",
    titleColor: chart.ink, bodyColor: chart.ink, borderColor: chart.grid, borderWidth: 1,
    padding: 12, cornerRadius: 14, boxPadding: 6, usePointStyle: true,
    titleFont: { ...chart.font, weight: 700 as const, size: 14 }, bodyFont: { ...chart.font, size: 14 },
  };
}

/** Interactive doughnut: hovering shows the share, clicking a segment calls `onSelect`. */
export function DistributionDoughnut({ segments, total, centerLabel, onSelect }: {
  segments: Array<{ key: string; label: string; value: number; color: string }>;
  total: number; centerLabel: string; onSelect?: (key: string) => void;
}) {
  const chart = useChartTheme();
  const reduce = useReducedMotion();
  const visible = segments.filter((segment) => segment.value > 0);
  const data: ChartData<"doughnut"> = {
    labels: visible.map((segment) => segment.label),
    datasets: [{
      data: visible.map((segment) => segment.value),
      backgroundColor: visible.map((segment) => chart.color(segment.color)),
      borderColor: chart.surface, borderWidth: 3, borderRadius: 6, hoverOffset: 6, spacing: 1,
    }],
  };
  const options: ChartOptions<"doughnut"> = {
    cutout: "72%", responsive: true, maintainAspectRatio: false,
    animation: reduce ? false : { duration: 700, easing: "easeOutQuart" },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...tooltipBase(chart),
        backgroundColor: chart.surface,
        callbacks: {
          label: (item: TooltipItem<"doughnut">) => {
            const value = Number(item.raw);
            return ` ${nf.format(value)} · ${total ? nf.format(value * 100 / total) : 0} %`;
          },
        },
      },
    },
    onHover: (event, elements) => {
      const target = event.native?.target as HTMLElement | undefined;
      if (target) target.style.cursor = elements.length && onSelect ? "pointer" : "default";
    },
    onClick: (_event, elements) => {
      const index = elements[0]?.index;
      if (index !== undefined) onSelect?.(visible[index].key);
    },
  };
  return (
    <div className="relative mx-auto aspect-square @container w-full max-w-[220px]">
      <Doughnut className="relative z-10" data={data} options={options}
        aria-label={`${centerLabel}: ${visible.map((segment) => `${segment.label} ${nf.format(segment.value)}`).join(", ")}`} role="img" />
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <span className="tnum text-[clamp(18px,15cqi,32px)] leading-none font-bold">{nf.format(total)}</span>
        <span className="mt-1 text-[13px] text-muted">{centerLabel}</span>
      </div>
    </div>
  );
}

/** Fit Chart.js labels to the canvas, including names containing long unbroken words. */
function wrapLabel(ctx: CanvasRenderingContext2D, text: string, width: number, font: string, maxLines = Infinity) {
  ctx.save();
  ctx.font = font;
  const lines: string[] = [];
  let remaining = text.trim();
  while (remaining) {
    if (ctx.measureText(remaining).width <= width) {
      lines.push(remaining);
      break;
    }
    const last = lines.length + 1 === maxLines;
    const chars = Array.from(remaining);
    let count = 1;
    while (count < chars.length && ctx.measureText(chars.slice(0, count + 1).join("") + (last ? "…" : "")).width <= width) count++;
    const part = chars.slice(0, count).join("");
    if (last) {
      lines.push(part.trimEnd() + "…");
      break;
    }
    const split = part.lastIndexOf(" ");
    const line = split > 0 && remaining[part.length] !== " " ? part.slice(0, split) : part;
    lines.push(line.trimEnd());
    remaining = remaining.slice(line.length).trimStart();
  }
  ctx.restore();
  return lines;
}

/** Rounded horizontal stacked bars (active / inactive programs per IES). Clicking a bar opens that IES. */
export function ProgramsByIesBars({ rows, onSelect }: {
  rows: Array<{ key: string; label: string; active: number; inactive: number }>; onSelect?: (key: string) => void;
}) {
  const chart = useChartTheme();
  const reduce = useReducedMotion();
  const data: ChartData<"bar"> = {
    labels: rows.map((row) => row.label),
    datasets: [
      { label: "Activos", data: rows.map((row) => row.active), backgroundColor: chart.color("--chart-2"), borderRadius: 8, borderSkipped: false, barThickness: 16 },
      { label: "Inactivos", data: rows.map((row) => row.inactive), backgroundColor: chart.color("--chart-6"), borderRadius: 8, borderSkipped: false, barThickness: 16 },
    ],
  };
  const options: ChartOptions<"bar"> = {
    indexAxis: "y", responsive: true, maintainAspectRatio: false,
    animation: reduce ? false : { duration: 600, easing: "easeOutQuart" },
    scales: {
      x: { stacked: true, beginAtZero: true, grid: { color: chart.grid }, border: { display: false }, ticks: { color: chart.muted, font: chart.font, precision: 0 } },
      y: {
        stacked: true, grid: { display: false }, border: { display: false },
        ticks: {
          color: chart.ink, font: { ...chart.font, size: 13 },
          callback(value) {
            const label = this.getLabelForValue(Number(value));
            return wrapLabel(this.chart.ctx, label, Math.min(185, this.chart.width * 0.44), `13px ${chart.font.family}`, 2);
          },
        },
      },
    },
    plugins: {
      legend: { position: "bottom", align: "start", labels: { color: chart.muted, font: chart.font, usePointStyle: true, pointStyle: "circle", boxWidth: 8, padding: 16 } },
      tooltip: {
        ...tooltipBase(chart), backgroundColor: chart.surface,
        callbacks: {
          title(items) {
            const { ctx, width } = this.chart;
            return wrapLabel(ctx, items[0]?.label ?? "", width - 44, `700 14px ${chart.font.family}`);
          },
          label: (item) => ` ${item.dataset.label}: ${nf.format(Number(item.raw))}`,
        },
      },
    },
    onHover: (event, elements) => {
      const target = event.native?.target as HTMLElement | undefined;
      if (target) target.style.cursor = elements.length && onSelect ? "pointer" : "default";
    },
    onClick: (_event, elements) => {
      const index = elements[0]?.index;
      if (index !== undefined) onSelect?.(rows[index].key);
    },
  };
  return (
    <div style={{ height: Math.max(160, rows.length * 44 + 60) }}>
      <Bar data={data} options={options} role="img"
        aria-label={`Programas por institución: ${rows.map((row) => `${row.label}, ${row.active} activos y ${row.inactive} inactivos`).join("; ")}`} />
    </div>
  );
}

type InstitutionRow = {
  name: string;
  beneficiaries: number;
  riskPct: number | null;
  pendingPct: number | null;
};

export function InstitutionBars({ rows, scale, shortenNames = true, onSelect }: {
  rows: InstitutionRow[]; scale: number;
  /** Abbreviates university names on the axis; programs keep their full name. */
  shortenNames?: boolean;
  onSelect?: (index: number) => void;
}) {
  const chart = useChartTheme();
  const reduce = useReducedMotion();
  const percent = (value: number | null) => value == null ? "Sin datos" : `${nf.format(Math.abs(value))}%`;
  const data: ChartData<"bar"> = {
    labels: rows.map((row) => row.name),
    datasets: [
      {
        label: "Riesgo alto",
        data: rows.map((row) => row.riskPct),
        backgroundColor: chart.color("--chart-1"),
        borderRadius: { topLeft: 5, topRight: 5 },
      },
      {
        label: "Fichas pendientes",
        // Only the direction is negative. Both indicators are shares of the same population.
        data: rows.map((row) => row.pendingPct == null ? null : -row.pendingPct),
        backgroundColor: chart.color("--chart-2"),
        borderRadius: { bottomLeft: 5, bottomRight: 5 },
      },
    ],
  };
  const options: ChartOptions<"bar"> = {
    responsive: true, maintainAspectRatio: false,
    animation: reduce ? false : { duration: 450, easing: "easeOutQuart" },
    interaction: { mode: "index", intersect: false, axis: "x" },
    datasets: { bar: { maxBarThickness: 42, barPercentage: 0.78, borderSkipped: false } },
    scales: {
      x: {
        stacked: true, grid: { display: false }, border: { display: false },
        ticks: {
          color: chart.muted, font: { ...chart.font, size: 11 }, maxRotation: 0, autoSkip: false,
          callback(value) {
            const width = this.width / rows.length - 6;
            const raw = this.getLabelForValue(Number(value));
            const label = shortenNames
              ? raw
                  .replace(/^Universidad\s+/i, "U. ")
                  .replace(/^Institución Universitaria\s+/i, "I. U. ")
                  .replace(/^Instituto\s+/i, "Inst. ")
              : raw;
            return wrapLabel(this.chart.ctx, label, width, `11px ${chart.font.family}`, 2);
          },
        },
      },
      y: {
        stacked: true, min: -scale, max: scale, border: { display: false },
        grid: { drawTicks: false, color: (ctx) => ctx.tick.value === 0 ? chart.muted : chart.grid },
        ticks: {
          stepSize: scale / 2, color: chart.muted, font: { ...chart.font, size: 11 },
          padding: 8, callback: (value) => percent(Number(value)),
        },
      },
    },
    plugins: {
      legend: {
        align: "end", onClick: () => {},
        labels: { color: chart.ink, font: chart.font, boxWidth: 9, boxHeight: 9, padding: 16, useBorderRadius: true, borderRadius: 2 },
      },
      tooltip: {
        ...tooltipBase(chart),
        callbacks: {
          title(items) {
            const { ctx, width } = this.chart;
            return wrapLabel(ctx, items[0]?.label ?? "", width - 44, `700 14px ${chart.font.family}`);
          },
          afterTitle: ([item]) => item ? `${nf.format(rows[item.dataIndex].beneficiaries)} estudiantes` : "",
          label: (item) => ` ${item.dataset.label}: ${percent(item.parsed.y)}`,
        },
      },
    },
    onHover: (event, elements) => {
      const target = event.native?.target as HTMLElement | undefined;
      if (target) target.style.cursor = elements.length && onSelect ? "pointer" : "default";
    },
    onClick: (_event, elements) => {
      const index = elements[0]?.index;
      if (index !== undefined) onSelect?.(index);
    },
  };
  return (
    <div className="overflow-x-auto">
      <div className="relative h-[300px]" style={{ minWidth: rows.length * 68 + 48 }}>
        <Bar data={data} options={options} role="img"
          aria-label={rows.map((row) => `${row.name}, ${nf.format(row.beneficiaries)} estudiantes, riesgo alto ${percent(row.riskPct)}, fichas pendientes ${percent(row.pendingPct)}`).join("; ")} />
      </div>
    </div>
  );
}
