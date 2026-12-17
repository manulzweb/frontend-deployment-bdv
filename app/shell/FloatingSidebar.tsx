import { useState } from "react";
import { NavLink, useLocation, matchPath } from "react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { spring } from "~/shared/motion";
import { LogOut } from "lucide-react";
import { AccountMenu, useLogout } from "./AccountMenu";
import { visibleSections, type NavItem } from "./navigation";

export const isActive = (item: NavItem, pathname: string) =>
  item.end ? pathname === item.to : !!matchPath(`${item.to}/*`, pathname);

/** Brand lockup: official city mark + program name. */
export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <img src="/dashboard/barranquilla.svg" alt="Alcaldía de Barranquilla" className="h-10 w-auto shrink-0 dark:brightness-0 dark:invert" />
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate font-display text-[16px] font-bold">Beca de tu Vida</p>
          <p className="truncate font-display text-xs text-muted">Secretaría de Educación</p>
        </div>
      )}
    </div>
  );
}

/** macOS-style floating translucent sidebar; collapses to an icon rail (⌘/Ctrl + B). */
export function FloatingSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { logout, busy } = useLogout();
  const usuario = useUsuario();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState<string[]>([]);
  const reduceMotion = useReducedMotion();
  const sections = visibleSections(usuario);
  return (
    <aside aria-label="Navegación principal" className="sidebar glass">
      <div className={`flex h-[76px] shrink-0 items-center gap-1 px-3 ${collapsed ? "justify-center" : "justify-between"}`}>
        {!collapsed && <Brand />}
        <button type="button" onClick={onToggle} aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
          aria-keyshortcuts="Control+B Meta+B" title={`${collapsed ? "Expandir" : "Contraer"} (Ctrl+B)`}
          className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-primary-soft hover:text-ink">
          {collapsed ? <PanelLeftOpen size={19} aria-hidden /> : <PanelLeftClose size={19} aria-hidden />}
        </button>
      </div>
      <nav className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {sections.map((section) => (
          <div key={section.title} className="mb-4">
            <button type="button" disabled={collapsed} aria-expanded={collapsed || !closed.includes(section.title)}
              onClick={() => setClosed((prev) => prev.includes(section.title) ? prev.filter((t) => t !== section.title) : [...prev, section.title])}
              className={`flex h-8 w-full items-center justify-between px-3 text-xs font-semibold tracking-wide text-muted uppercase hover:text-ink ${collapsed ? "invisible" : ""}`}>
              {section.title}
              <ChevronDown size={14} className={closed.includes(section.title) ? "-rotate-90" : ""} aria-hidden />
            </button>
            <AnimatePresence initial={false}>
              {(collapsed || !closed.includes(section.title)) && (
                <motion.ul
                  key={section.title}
                  initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className={collapsed ? "grid gap-0.5 overflow-hidden" : "relative ml-1 grid gap-0.5 overflow-hidden border-l border-line pl-2"}
                >
              {section.items.map((item, index) => {
                const active = isActive(item, pathname);
                const Icon = item.icon;
                return (
                  <motion.li key={item.to}
                    initial={reduceMotion ? false : { opacity: 0, y: -3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.14, delay: reduceMotion ? 0 : index * 0.018 }}>
                    <NavLink to={item.to} end={item.end} title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className={`relative isolate flex h-11 items-center gap-3 rounded-[14px] px-3 text-[15px] transition-colors ${collapsed ? "justify-center" : ""} ${active ? "font-bold text-secondary" : "text-muted hover:text-ink"}`}>
                      {active && (
                        <motion.span layoutId="sidebar-active" transition={spring}
                          className="absolute inset-0 -z-10 rounded-[14px] institutional-nav-active" />
                      )}
                      <Icon size={19} aria-hidden className={active ? "shrink-0 text-secondary" : "shrink-0"} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  </motion.li>
                );
              })}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
        ))}
      </nav>
      <div className={`flex ${collapsed ? "flex-col" : ""} min-h-[76px] shrink-0 items-center justify-center border-t border-line p-2`}>
        <AccountMenu sidebar compact={collapsed} />
        <button type="button" title="Cerrar sesión" aria-label="Cerrar sesión" disabled={busy} onClick={logout} className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-primary-soft"><LogOut size={18} /></button>
      </div>
    </aside>
  );
}
