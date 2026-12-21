import { ChevronRight, Eye } from "lucide-react";
import type { AcademicPeriod } from "../types/period.types";
import { formatDisplayDate as date } from "../utils/date";
import { PeriodStatusBadge } from "./PeriodStatusBadge";

export function PeriodTable({ periods, select }: {
  periods: AcademicPeriod[]; select: (id: string) => void;
}) {
  return <>
    <ul className="divide-y divide-line lg:hidden">
      {periods.map(p => <li key={p.id}>
        <button className="list-row py-4" onClick={() => select(p.id)}>
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <strong className="break-all text-lg">{p.code}</strong><PeriodStatusBadge status={p.status} />
            </span>
            <span className="tnum text-sm text-muted">{date(p.startDate)} – {date(p.endDate)}</span>
            <span className="tnum text-sm">Notas hasta el {date(p.gradeDeadline)}</span>
          </span>
          <ChevronRight size={18} className="text-muted" aria-hidden />
        </button>
      </li>)}
    </ul>
    <div className="hidden overflow-x-auto lg:block">
      <table className="tnum w-full text-left [&_td]:px-3 [&_th]:px-3 [&_th]:py-4">
        <caption className="sr-only">Calendario de periodos académicos</caption>
        <thead className="bg-surface-2 text-sm text-muted"><tr>
          {["Periodo","Estado","Inicio","Fin","Plazo de notas","Detalle"].map(label => <th key={label} scope="col" className={label === "Detalle" ? "text-center" : undefined}>{label}</th>)}
        </tr></thead>
        <tbody>{periods.map(p => <tr key={p.id} className="border-t border-line hover:bg-surface-2">
          <th scope="row" className="max-w-48 break-all">{p.code}</th>
          <td><PeriodStatusBadge status={p.status} /></td>
          <td>{date(p.startDate)}</td><td>{date(p.endDate)}</td><td>{date(p.gradeDeadline)}</td>
          <td className="text-center">
            <button type="button" aria-label={`Ver periodo ${p.code}`} onClick={() => select(p.id)}
              className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2 text-[13px] font-semibold text-secondary hover:bg-secondary-soft">
              <Eye size={16} aria-hidden /> Ver
            </button>
          </td>
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}
