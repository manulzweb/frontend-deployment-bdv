import { NavLink, useLocation } from "react-router";
import { motion } from "motion/react";
import { Ellipsis } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { spring } from "~/shared/motion";
import { isActive } from "./FloatingSidebar";
import { tabItems, visibleSections } from "./navigation";

/** Floating translucent tab bar for one-handed use; the active pill springs between tabs. */
export function FloatingTabBar({ onMore }: { onMore: () => void }) {
  const usuario = useUsuario();
  const { pathname } = useLocation();
  const all = visibleSections(usuario).flatMap((section) => section.items);
  const tabs = tabItems(usuario).map((to) => all.find((item) => item.to === to)).filter((item) => !!item);
  const moreActive = !tabs.some((item) => isActive(item, pathname));
  const cell = "relative z-0 flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors";
  const pill = <motion.span layoutId="tab-active" transition={spring} className="absolute inset-x-1 inset-y-1.5 -z-10 rounded-[22px] bg-primary-soft" />;
  return (
    <nav aria-label="Navegación inferior" className="tab-bar glass">
      <ul className="grid h-full grid-flow-col auto-cols-fr px-1.5">
        {tabs.map((item) => {
          const active = isActive(item, pathname);
          const Icon = item.icon;
          return (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} className={`${cell} press ${active ? "text-ink" : "text-muted"}`}>
                {active && pill}
                <Icon size={22} aria-hidden strokeWidth={active ? 2.2 : 1.8} className={active ? "text-secondary" : ""} />
                <span>{item.short ?? item.label}</span>
              </NavLink>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onMore} aria-haspopup="dialog" className={`${cell} press w-full ${moreActive ? "text-ink" : "text-muted"}`}>
            {moreActive && pill}
            <Ellipsis size={22} aria-hidden className={moreActive ? "text-secondary" : ""} />
            <span>Más</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
