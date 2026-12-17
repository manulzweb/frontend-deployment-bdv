import { ChevronRight } from "lucide-react";
import { Link, useLocation } from "react-router";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Surface } from "~/shared/ui/primitives";
import { INSTITUTION_STATUS_BADGES } from "../constants/institutionStatus";
import type { Institution } from "../types/institution.types";
import { formatContact } from "../utils/contact";

export function InstitutionTable({ institutions }: { institutions: Institution[] }) {
  const { search } = useLocation();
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
      <table aria-label="Instituciones" className="w-full table-fixed text-left wrap-anywhere [&_th]:px-4 [&_td]:p-4">
        <thead className="bg-surface-2 text-sm text-muted"><tr className="h-12">
          <th className="w-[35%]">Institución</th><th>NIT</th><th className="w-[30%]">Contacto</th><th className="w-32">Estado</th>
        </tr></thead>
        <tbody className="divide-y divide-line">{institutions.map(ies => <tr key={ies.id} className="hover:bg-surface-2">
          <th scope="row"><Link {...detail(ies)} className="flex min-h-11 items-center gap-2 py-3 hover:underline">
            {ies.name}<ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />
          </Link></th>
          <td className="tnum">{ies.taxId}</td><td className="text-sm text-muted">{formatContact(ies.contactInfo)}</td>
          <td>{status(ies)}</td>
        </tr>)}</tbody>
      </table>
    </Surface>
  </>;
}
