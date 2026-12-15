import { ETIQUETA_ROL, iniciales } from "../features/auth/rbac";
import { useUsuario } from "../features/auth/session";

export function DashboardHeader() {
  const user = useUsuario();
  return (
    <header className="flex min-h-[70px] items-center justify-between gap-3 border-b border-line bg-surface px-5 lg:px-[34px]">
      <div className="flex h-10 w-full max-w-[430px] min-w-0 items-center gap-2.5 rounded-lg border border-line px-3">
        <img src="/dashboard/search.svg" alt="" className="shrink-0" />
        <span className="flex-1 truncate text-xs text-muted">Buscar estudiante, documento o universidad...</span>
        <kbd className="hidden shrink-0 rounded-sm border border-line bg-canvas px-1.5 py-[3px] text-[9px] text-muted sm:inline">⌘ K</kbd>
      </div>
      <div className="flex shrink-0 items-center gap-3 lg:gap-[18px]">
        <button type="button" disabled aria-label="Notificaciones" className="relative grid size-[37px] place-items-center rounded-lg border border-line">
          <img src="/dashboard/notifications.svg" alt="" />
          <span className="absolute top-[7px] left-[21px] size-1.5 rounded-full border border-surface bg-[#e25252]" />
        </button>
        <div className="flex items-center gap-2.5">
          <span className="grid size-[37px] place-items-center rounded-full bg-secondary-soft text-[11px] font-bold text-secondary" aria-hidden="true">{iniciales(user?.nombre ?? "")}</span>
          <div className="sr-only sm:not-sr-only sm:w-[110px]">
            <p className="truncate text-[11px] font-bold">{user?.nombre}</p>
            <p className="mt-0.5 text-[9px] text-muted">{user ? ETIQUETA_ROL[user.rol] : ""}</p>
          </div>
          <img src="/dashboard/profile.svg" alt="" className="hidden rotate-90 sm:block" />
        </div>
      </div>
    </header>
  );
}
