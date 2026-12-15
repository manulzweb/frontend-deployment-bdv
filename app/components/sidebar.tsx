import { Link, NavLink } from "react-router";

const navigation = [
  { label: "Inicio", icon: "home", to: "/" },
  { label: "Entrevistas", icon: "interviews" },
  { label: "Admisiones", icon: "admissions", count: 18 },
  { label: "Estudiantes", icon: "students", to: "/estudiantes" },
  {
    label: "Beneficiarios",
    icon: "beneficiaries",
    to: "/beneficiarios",
    end: false,
  },
  { label: "Seguimiento", icon: "tracking", count: 7 },
  { label: "Plan de condonación", icon: "forgiveness" },
  { label: "Reportes", icon: "reports" },
];

function SidebarItem({
  label,
  icon,
  count,
  to,
  end = true,
}: {
  label: string;
  icon: string;
  count?: number;
  to?: string;
  /** Set to false to keep the item active on its subroutes (e.g. /instituciones/:id/...). */
  end?: boolean;
}) {
  const row =
    "flex min-h-[42px] items-center gap-3 rounded-lg px-3 text-[13px]";
  const content = (
    <>
      <img
        src={`/dashboard/${icon}.svg`}
        alt=""
        className="size-[19px] shrink-0"
      />
      <span className="flex-1">{label}</span>
      {count !== undefined && (
        <span className="min-w-[22px] rounded-full bg-white/15 px-1.5 py-[3px] text-center text-[9px] font-bold">
          {count}
        </span>
      )}
    </>
  );

  return (
    <li>
      {to ? (
        <NavLink
          to={to}
          end={end}
          className={`${row} hover:bg-white/10 aria-[current=page]:bg-brand-green aria-[current=page]:font-bold aria-[current=page]:text-white`}
        >
          {content}
        </NavLink>
      ) : (
        <span className={row} aria-disabled="true">
          {content}
        </span>
      )}
    </li>
  );
}

export function Sidebar() {
  const navigate = useNavigate();
  const user = useUsuario();
  const items = navegacionPermitida(user, NAVEGACION);
  const adminItems = navegacionPermitida(user, NAVEGACION_ADMIN);
  const sectionTitle = "mb-2 font-display text-[11px] leading-[14px] font-bold tracking-[1.26px] text-[#6f98b0] uppercase";
  const sectionTitle =
    "mb-2 font-display text-[11px] leading-[14px] font-bold tracking-[1.26px] text-[#6f98b0] uppercase";

  return (
    <aside className="flex flex-col bg-brand-blue text-[#aec7d7] md:sticky md:top-0 md:h-dvh md:self-start">
      <div className="flex min-h-[97px] shrink-0 items-center px-[18px] font-display text-white">
        <img src="/dashboard/barranquilla.svg" alt="" className="shrink-0" />
        <p className="text-lg leading-[21px]">
          Alcaldía de
          <span className="block text-xl font-semibold tracking-[2px]">
            Barranquilla
          </span>
        </p>
      </div>
      <nav
        aria-label="Navegación principal"
        className="px-3 md:min-h-0 md:overflow-y-auto"
      >
        <p className={sectionTitle}>Navegación</p>
        <ul className="grid grid-cols-2 gap-0.5 md:grid-cols-1">
          {items.map(({ requisito: _r, ...item }) => <SidebarItem key={item.label} {...item} />)}
          {navigation.map((item) => (
            <SidebarItem key={item.label} {...item} />
          ))}
        </ul>
        <p className={`mt-[22px] ${sectionTitle}`}>Administración</p>
        <ul className="grid grid-cols-2 gap-0.5 md:grid-cols-1">
          <SidebarItem
            label="Instituciones"
            icon="institutions"
            to="/instituciones"
            end={false}
          />
          <SidebarItem label="Periodos" icon="periods" to="/periods" />
          <SidebarItem label="Configuración" icon="settings" />
        </ul>
        {adminItems.length > 0 && <>
          <p className={`mt-[22px] ${sectionTitle}`}>Administración</p>
          <ul className="grid grid-cols-2 gap-0.5 md:grid-cols-1">
            {adminItems.map(({ requisito: _r, ...item }) => <SidebarItem key={item.label} {...item} />)}
          </ul>
        </>}
      </nav>
      <div className="mx-4 flex flex-1 items-center py-5 md:pb-[34px]">
        <div className="min-h-[156px] w-full rounded-xl border border-white/10 bg-white/[.04] p-[15px]">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-green">
            <img src="/dashboard/help.svg" alt="" />
          </span>
          <p className="mt-3 font-display text-[13px] font-bold text-white">¿Necesitas ayuda?</p>
          <p className="mt-1 text-[10px] leading-[14px] text-[#8fafc2]">Consulta la guía para gestionar el programa.</p>
          <p className="mt-2.5 text-[10px] font-bold text-[#80ddba]" aria-disabled="true">Ir al centro de ayuda</p>
        </div>
      </div>
      <button
        type="button"
        onClick={async () => { try { await logout(); } finally { navigate("/", { replace: true }); } }}
        className="flex cursor-pointer items-center gap-2.5 border-t border-white/[.08] px-[27px] py-[17px] text-left text-xs text-[#93b0c2] hover:bg-white/10"

      <Link
        to="/login"
        className="mt-auto flex shrink-0 items-center gap-2.5 border-t border-white/[.08] px-[27px] py-[17px] text-xs text-[#93b0c2] hover:bg-white/10"
      >
        <img src="/dashboard/logout.svg" alt="" />
        Cerrar sesión
      </button>
    </aside>
  );
}
