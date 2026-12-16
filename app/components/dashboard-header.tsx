import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { logout } from "../features/auth/auth";
import { ETIQUETA_ROL, iniciales } from "../features/auth/rbac";
import { useUsuario } from "../features/auth/session";
import { useAppDispatch } from "~/store/hooks";
import { sessionEnded } from "~/store/store";

const popupClass =
  "z-50 rounded-panel border border-line bg-surface text-ink shadow-xl outline-none";

export function DashboardHeader() {
  const user = useUsuario();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  // Ctrl+K (⌘K on Mac) moves the focus to the search, as the hint says.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const search = (event: FormEvent) => {
    event.preventDefault();
    const term = query.trim();
    navigate(term ? `/estudiantes?q=${encodeURIComponent(term)}` : "/estudiantes");
  };

  const signOut = async () => {
    try {
      await logout();
    } catch (cause) {
      // The local session is cleared even when the server call fails, so the user still reaches /login.
      console.error("Logout request failed; local session was cleared anyway.", cause);
    } finally {
      dispatch(sessionEnded());
      navigate("/login", { replace: true });
    }
  };

  return (
    <header className="flex min-h-[70px] items-center justify-between gap-3 border-b border-line bg-surface px-5 lg:px-[34px]">
      <form
        role="search"
        onSubmit={search}
        className="flex h-10 w-full max-w-[430px] min-w-0 items-center gap-2.5 rounded-lg border border-line px-3 focus-within:border-secondary"
      >
        <img src="/dashboard/search.svg" alt="" className="shrink-0" />
        <label htmlFor="header-search" className="sr-only">
          Buscar estudiante por nombre o documento
        </label>
        <input
          ref={searchRef}
          id="header-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar estudiante o documento..."
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted focus-visible:outline-none"
        />
        <kbd className="hidden shrink-0 rounded-sm border border-line bg-canvas px-1.5 py-[3px] text-xs text-muted sm:inline" aria-hidden="true">
          Ctrl K
        </kbd>
      </form>

      <div className="flex shrink-0 items-center gap-3 lg:gap-[18px]">
        <Popover>
          <PopoverTrigger
            aria-label="Notificaciones"
            className="grid size-[37px] place-items-center rounded-lg border border-line bg-surface hover:bg-primary-soft"
          >
            <img src="/dashboard/notifications.svg" alt="" />
          </PopoverTrigger>
          <PopoverContent side="bottom" align="end" sideOffset={8} className={`${popupClass} w-72 p-4`}>
            <PopoverTitle className="text-base">Notificaciones</PopoverTitle>
            <PopoverDescription className="mt-1 text-sm text-muted">
              No tienes notificaciones nuevas. Los avisos de apertura de periodos y sus plazos llegan a tu correo.
            </PopoverDescription>
          </PopoverContent>
        </Popover>

        <Menu>
          <MenuTrigger
            aria-label="Menú de la cuenta"
            className="flex items-center gap-2.5 rounded-lg border-0 bg-transparent p-1 text-left text-ink hover:bg-primary-soft"
          >
            <span className="grid size-[37px] place-items-center rounded-full bg-secondary-soft text-xs font-bold text-success-ink" aria-hidden="true">
              {iniciales(user?.nombre ?? "")}
            </span>
            <span className="sr-only sm:not-sr-only sm:w-[110px]">
              <span className="block truncate text-xs font-bold">{user?.nombre}</span>
              <span className="mt-0.5 block text-xs text-muted">{user ? ETIQUETA_ROL[user.rol] : ""}</span>
            </span>
            <img src="/dashboard/profile.svg" alt="" className="hidden rotate-90 sm:block" />
          </MenuTrigger>
          <MenuContent side="bottom" align="end" sideOffset={8} className={`${popupClass} min-w-52 p-1.5`}>
            <MenuItem value="inicio" onSelect={() => navigate("/")} className="rounded-control px-3 py-2 text-sm">
              Mi acceso
            </MenuItem>
            <MenuSeparator className="my-1 border-t border-line" />
            <MenuItem value="logout" onSelect={signOut} className="rounded-control px-3 py-2 text-sm text-danger-ink">
              Cerrar sesión
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </header>
  );
}
