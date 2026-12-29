import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Surface } from "~/shared/ui/primitives";
import { PROGRAM_SCHEDULE_LABELS, PROGRAM_STATUS_BADGES } from "../constants/programs";
import type { Program } from "../types/program.types";

export function BeneficiariesLink({ program }: { program: Program }) {
  const params = new URLSearchParams({ iesId: program.iesId, programId: program.id });
  return <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-secondary hover:underline tnum"
    to={`/beneficiarios?${params}`} aria-label={`Ver beneficiarios de ${program.name}`}>
    {program.beneficiaryCount.toLocaleString("es-CO")} {program.beneficiaryCount === 1 ? "beneficiario" : "beneficiarios"}
  </Link>;
}

export function ProgramTable({ programs, onView }: { programs: Program[]; onView: (id: string) => void }) {
  const badge = (p: Program) => <StatusBadge status={p.active ? "ACTIVE" : "INACTIVE"} options={PROGRAM_STATUS_BADGES} />;
  const title = (p: Program) => <button type="button" onClick={() => onView(p.id)}
    className="flex min-h-11 w-full items-center justify-between gap-2 text-left font-semibold wrap-anywhere hover:underline">
    {p.name}<ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />
  </button>;
  return <>
    <ul className="list-group lg:hidden">
      {programs.map(p => <li key={p.id} className="list-row flex-col items-stretch gap-1 py-3">
        {title(p)}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          {PROGRAM_SCHEDULE_LABELS[p.schedule]} · {p.durationSemesters} {p.durationSemesters === 1 ? "semestre" : "semestres"} {badge(p)}
        </div>
        <BeneficiariesLink program={p} />
      </li>)}
    </ul>
    <Surface className="hidden overflow-hidden p-0 lg:block">
      <div className="overflow-x-auto">
        <table aria-label="Programas académicos" className="w-full min-w-[720px] table-fixed text-left [&_th]:px-3 [&_td]:p-3 lg:[&_tr>:first-child]:pl-8">
          <thead className="bg-surface-2 text-sm text-muted"><tr className="h-12">
            <th className="w-[30%]">Programa</th><th className="w-[14%]">Jornada</th><th className="w-[13%]">Semestres</th><th className="w-[17%]">Estado</th><th className="w-[26%]">Beneficiarios</th>
          </tr></thead>
          <tbody className="divide-y divide-line">{programs.map(p => <tr key={p.id} className="hover:bg-surface-2">
            <th scope="row" className="py-2">{title(p)}</th><td>{PROGRAM_SCHEDULE_LABELS[p.schedule]}</td>
            <td className="tnum">{p.durationSemesters}</td><td>{badge(p)}</td><td><BeneficiariesLink program={p} /></td>
          </tr>)}</tbody>
        </table>
      </div>
    </Surface>
  </>;
}
