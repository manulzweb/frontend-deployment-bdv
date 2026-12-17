import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Search } from "lucide-react";
import { duration, easeOut } from "~/shared/motion";
import { AccountMenu } from "./AccountMenu";
import { NotificationCenter } from "./NotificationCenter";
import { breadcrumbsFor } from "./navigation";

/**
 * Sticky bar: transparent over the large page title, turning to glass with a compact title once
 * the page scrolls (iOS large-title behavior). Breadcrumbs on desktop, brand on phones.
 */
export function AppHeader({ onSearch }: { onSearch: () => void }) {
  const { pathname } = useLocation();
  const crumbs = breadcrumbsFor(pathname);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 28);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  const title = crumbs.at(-1)?.label ?? "Beca de tu Vida";

  return (
    <header className="app-header" data-scrolled={scrolled}>
      <div className="mx-auto flex min-h-12 w-full max-w-[1440px] items-center gap-2">
        <div className="relative flex min-w-0 flex-1 items-center">
          {/* Phones: city mark until the page scrolls, then the compact page title. */}
          <AnimatePresence initial={false} mode="popLayout">
            {scrolled ? (
              <motion.p key="title" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: duration.standard, ease: easeOut }}
                className="truncate text-[17px] font-bold lg:hidden">{title}</motion.p>
            ) : (
              <motion.div key="brand" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                transition={{ duration: duration.fast }} className="flex items-center gap-2 lg:hidden">
                <img src="/dashboard/barranquilla.svg" alt="Alcaldía de Barranquilla" className="h-8 w-auto dark:brightness-0 dark:invert" />
                <span className="text-[16px] font-bold">Beca de tu Vida</span>
              </motion.div>
            )}
          </AnimatePresence>
          <nav aria-label="Ruta de navegación" className="hidden min-w-0 lg:block">
            <ol className="flex items-center gap-1 text-[14px]">
              <li><Link to="/" className="rounded-md px-1 text-muted hover:text-ink">Inicio</Link></li>
              {crumbs.filter((crumb) => crumb.label !== "Inicio").map((crumb, index, list) => (
                <li key={crumb.label} className="flex min-w-0 items-center gap-1">
                  <ChevronRight size={14} aria-hidden className="shrink-0 text-faint" />
                  {crumb.to && index < list.length - 1
                    ? <Link to={crumb.to} className="truncate rounded-md px-1 text-muted hover:text-ink">{crumb.label}</Link>
                    : <span aria-current="page" className="truncate px-1 font-semibold text-ink">{crumb.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
        </div>

        <button type="button" onClick={onSearch} aria-keyshortcuts="Control+K Meta+K"
          className="institutional-search hidden h-11 w-[min(360px,32vw)] items-center gap-2.5 rounded-full bg-primary-soft px-4 text-left text-[15px] text-faint transition-colors hover:text-muted lg:flex">
          <Search size={17} aria-hidden />
          <span className="flex-1 truncate">Buscar en Beca de tu Vida</span>
          <kbd className="rounded-[7px] bg-surface px-1.5 py-0.5 text-[12px] text-muted shadow-[0_0_0_.5px_var(--line)]">Ctrl K</kbd>
        </button>
        <button type="button" onClick={onSearch} aria-label="Buscar"
          className="grid size-11 place-items-center rounded-full text-ink transition-colors hover:bg-primary-soft lg:hidden">
          <Search size={20} aria-hidden />
        </button>
        <NotificationCenter />
        <div className="lg:hidden"><AccountMenu compact /></div>
      </div>
    </header>
  );
}
