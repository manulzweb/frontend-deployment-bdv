import { ChevronRight } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Surface } from "~/shared/ui/primitives";
import { INSTITUTION_STATUS_BADGES } from "../constants/institutionStatus";
import type { Institution } from "../types/institution.types";
import { formatContact } from "../utils/contact";

export function InstitutionTable({ institutions }: { institutions: Institution[] }) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const detail = (ies: Institution) => ({
    to: `/instituciones/${encodeURIComponent(ies.id)}/programas`, state: { directorySearch: search },
  });
  const status = (ies: Institution) => <StatusBadge status={ies.status} options={INSTITUTION_STATUS_BADGES} />;
  return <>
    <ul className="list-group lg:hidden">
      {institutions.map(ies => <li key={ies.id}>
        <Link {...detail(ies)} className="list-row">
          <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
            <strong>{ies.name}</strong>
            <span className="text-sm text-muted tnum">NIT {ies.taxId}</span>
            {status(ies)}
          </span>
          <ChevronRight size={18} aria-hidden className="text-muted" />
        </Link>
      </li>)}
    </ul>
    <Surface className="hidden overflow-hidden p-0 lg:block">
      <div className="overflow-x-auto">
        <table aria-label="Instituciones" className="w-full min-w-[720px] table-fixed text-left [&_th]:px-4 [&_td]:p-4 lg:[&_tr>:first-child]:pl-8">
          <thead className="bg-surface-2 text-sm text-muted"><tr className="h-12">
            <th className="w-[26%]">Institución</th><th className="w-[170px] text-center">NIT</th><th className="pl-14! pr-0! text-center">Contacto</th><th className="w-[160px] text-center">Estado</th>
            <th scope="col" className="w-16"><span className="sr-only">Abrir institución</span></th>
          </tr></thead>
          <tbody className="divide-y divide-line">{institutions.map(ies => <tr key={ies.id}
            onClick={() => { const { to, state } = detail(ies); void navigate(to, { state }); }}
            className="group cursor-pointer transition-colors hover:bg-surface-2">
            <th scope="row" className="wrap-anywhere">{ies.name}</th>
            <td className="tnum whitespace-nowrap"><div className="mx-auto w-[104px]">{ies.taxId}</div></td><td className="pl-14! pr-0! text-sm text-muted wrap-anywhere"><div className="mx-auto max-w-[480px]">{formatContact(ies.contactInfo)}</div></td>
            <td className="text-center">{status(ies)}</td>
            <td className="py-3! pr-2! pl-0!">
              <Link {...detail(ies)} aria-label={`Abrir institución ${ies.name}`} onClick={(event) => event.stopPropagation()}
                className="ml-auto grid size-11 place-items-center rounded-[12px] text-muted group-hover:text-ink">
                <ChevronRight size={18} aria-hidden className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
              </Link>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
    </Surface>
  </>;
}
