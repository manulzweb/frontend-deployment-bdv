import { useSearchParams } from "react-router";
import { Check, ChevronDown } from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectItemIndicator, SelectLabel, SelectTrigger, SelectValue,
} from "@ui-sdk/react/select";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { currentPeriod } from "~/shell/data";

const STATUS_LABELS: Record<AcademicPeriod["status"], string> = {
  OPEN: "Abierto",
  SCHEDULED: "Programado",
  CLOSED: "Cerrado",
};

/** The semester asked for in the URL; the current one when it is missing or unknown. */
export function selectedPeriod(periods: AcademicPeriod[], id: string | null): AcademicPeriod | null {
  return periods.find((period) => period.id === id) ?? currentPeriod(periods);
}

/** The semester Inicio shows, kept in the URL so it survives a reload and can be shared. */
export function useSelectedSemester(periods: AcademicPeriod[] | null | undefined) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("periodo");
  const current = periods ? currentPeriod(periods) : null;
  const period = periods ? selectedPeriod(periods, requested) : null;
  const selectPeriod = (id: string) => setSearchParams((params) => {
    const next = new URLSearchParams(params);
    // The current semester stays out of the URL, so a saved link follows it when it changes.
    if (id === current?.id) next.delete("periodo");
    else next.set("periodo", id);
    return next;
  }, { replace: true, preventScrollReset: true });
  return { requested, current, period, selectPeriod };
}

/** One option per semester, in the order received (newest first). */
export function semesterOptions(periods: AcademicPeriod[]) {
  const currentId = currentPeriod(periods)?.id;
  return periods.map(({ id, code, status }) => ({
    value: id,
    label: `${code} · ${id === currentId ? "Actual" : STATUS_LABELS[status]}`,
  }));
}

/** Chooses the semester whose figures Inicio shows. */
export function SemesterSelect({ periods, value, onChange }: {
  periods: AcademicPeriod[]; value: string; onChange: (id: string) => void;
}) {
  const options = semesterOptions(periods);
  return (
    <div className="flex items-center gap-3 justify-self-end text-base text-ink">
      <Select items={options} value={value} onValueChange={(id) => { if (id) onChange(id); }}>
        <SelectLabel className="shrink-0 font-semibold whitespace-nowrap">Semestre</SelectLabel>
        <SelectTrigger className="input w-auto min-w-44">
          <SelectValue />
          <ChevronDown size={16} aria-hidden className="shrink-0 text-muted" />
        </SelectTrigger>
        {/* Four 40px rows are visible (plus top padding and borders); the rest scroll. */}
        <SelectContent align="end" sideOffset={6}
          className="max-h-[166px] w-(--anchor-width) overflow-y-auto overscroll-contain rounded-[12px] border border-line bg-surface px-1 pt-1 pb-0 text-ink shadow-[var(--shadow-float)] [scrollbar-width:thin]">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}
              className="flex h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 text-[14px] data-highlighted:bg-surface-2 data-selected:font-semibold">
              {option.label}
              <SelectItemIndicator><Check size={16} aria-hidden /></SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
