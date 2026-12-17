import { Outlet, useLocation, useNavigate } from "react-router";
import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { AppHeader } from "~/shell/AppHeader";
import { CommandPalette } from "~/shell/CommandPalette";
import { FloatingSidebar, isActive } from "~/shell/FloatingSidebar";
import { FloatingTabBar } from "~/shell/FloatingTabBar";
import { AccountPanel } from "~/shell/AccountMenu";
import { visibleSections } from "~/shell/navigation";
import { useUsuario } from "~/features/auth/session";
import { BottomSheet } from "~/shared/ui/Sheet";
import { duration, easeOut } from "~/shared/motion";

const COLLAPSE_KEY = "bdv:sidebar-collapsed";

export default function DashboardLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const usuario = useUsuario();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => { setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1"); }, []);
  const toggleSidebar = useCallback(() => setCollapsed((value) => {
    localStorage.setItem(COLLAPSE_KEY, value ? "0" : "1");
    return !value;
  }), []);

  useEffect(() => { setMoreOpen(false); }, [pathname]);

  // Keyboard shortcuts: Ctrl/⌘+K palette, Ctrl/⌘+B sidebar, "/" search when not typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable=true]");
      if (mod && event.key.toLowerCase() === "k") { event.preventDefault(); setPaletteOpen((open) => !open); }
      else if (mod && event.key.toLowerCase() === "b") { event.preventDefault(); toggleSidebar(); }
      else if (event.key === "/" && !typing && !mod) { event.preventDefault(); setPaletteOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  const sections = visibleSections(usuario);
  return (
    <div className="shell" data-collapsed={collapsed}>
      <FloatingSidebar collapsed={collapsed} onToggle={toggleSidebar} />
      <div className="shell-main">
        <AppHeader onSearch={() => setPaletteOpen(true)} />
        {/* Route change: a short fade-and-rise so the new page reads as new, never delaying input. */}
        {/* No exit animation: the outgoing page never holds up the next one. */}
        <motion.main key={pathname.split("/").slice(0, 2).join("/")} id="contenido" className="page"
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: duration.standard, ease: easeOut }}>
          <Outlet />
        </motion.main>
      </div>
      <FloatingTabBar onMore={() => setMoreOpen(true)} />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

      <BottomSheet open={moreOpen} onOpenChange={setMoreOpen} title="Más">
        <div className="grid gap-5">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="section-label">{section.title}</p>
              <div className="list-group">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item, pathname);
                  return (
                    <button key={item.to} type="button" onClick={() => navigate(item.to)} aria-current={active ? "page" : undefined}
                      className={`list-row press ${active ? "font-semibold" : ""}`}>
                      <span className={`grid size-8 place-items-center rounded-[9px] ${active ? "bg-accent text-white" : "bg-primary-soft text-ink"}`}>
                        <Icon size={17} aria-hidden />
                      </span>
                      <span className="flex-1">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="list-group"><AccountPanel onNavigate={() => setMoreOpen(false)} /></div>
        </div>
      </BottomSheet>
    </div>
  );
}
