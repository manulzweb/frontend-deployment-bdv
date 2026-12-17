import { NavLink, useLocation, matchPath } from "react-router";
import { motion } from "motion/react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { spring } from "~/shared/motion";
import { AccountMenu } from "./AccountMenu";
import { visibleSections, type NavItem } from "./navigation";

export const isActive = (item: NavItem, pathname: string) =>
  item.end ? pathname === item.to : !!matchPath(`${item.to}/*`, pathname);

/** Brand lockup: official city mark + program name. */
export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <img src="/dashboard/barranquilla.svg" alt="Alcaldía de Barranquilla" className="h-10 w-auto shrink-0 dark:brightness-0 dark:invert" />
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[16px] font-bold">Beca de tu Vida</p>
          <p className="truncate text-[12px] text-muted">Secretaría de Educación</p>
        </div>
      )}
    </div>
  );
}

/** macOS-style floating translucent sidebar; collapses to an icon rail (⌘/Ctrl + B). */
export function FloatingSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const usuario = useUsuario();
  const { pathname } = useLocation();
  const sections = visibleSections(usuario);
  return (
    <aside aria-label="Navegación principal" className="sidebar glass">
      <div className={`flex items-center gap-2 px-4 pt-5 pb-4 ${collapsed ? "flex-col" : "justify-between"}`}>
        <Brand collapsed={collapsed} />
        <button type="button" onClick={onToggle} aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
          aria-keyshortcuts="Control+B Meta+B" title={`${collapsed ? "Expandir" : "Contraer"} (Ctrl+B)`}
          className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-primary-soft hover:text-ink">
          {collapsed ? <PanelLeftOpen size={19} aria-hidden /> : <PanelLeftClose size={19} aria-hidden />}
        </button>
      </div>
      <nav className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {sections.map((section) => (
          <div key={section.title} className="mb-4">
            {!collapsed && <p className="px-3 pb-1.5 text-[12px] font-semibold tracking-wide text-faint uppercase">{section.title}</p>}
            <ul className="grid gap-0.5">
              {section.items.map((item) => {
                const active = isActive(item, pathname);
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink to={item.to} end={item.end} title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className={`relative isolate flex min-h-11 items-center gap-3 rounded-[14px] px-3 text-[15px] transition-colors ${collapsed ? "justify-center" : ""} ${active ? "font-semibold text-ink" : "text-muted hover:text-ink"}`}>
                      {active && (
                        <motion.span layoutId="sidebar-active" transition={spring}
                          className="absolute inset-0 -z-10 rounded-[14px] bg-surface shadow-[0_1px_3px_rgb(20_35_52/.08),0_0_0_.5px_var(--line)]" />
                      )}
                      <Icon size={19} aria-hidden className={active ? "text-secondary" : ""} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-2">
        <AccountMenu compact={collapsed} />
      </div>
    </aside>
  );
}
