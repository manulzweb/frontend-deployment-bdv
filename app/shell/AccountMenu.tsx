import { toast } from "sonner";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ChevronDown, CircleHelp, LogOut } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { logout } from "~/features/auth/auth";
import { ETIQUETA_ROL } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { useAppDispatch } from "~/store/hooks";
import { sessionEnded } from "~/store/store";
import { APPEARANCE_LABELS, useAppearance, type Appearance } from "~/shared/theme/appearance";
import { Avatar, SegmentedControl } from "~/shared/ui/primitives";

export function useLogout() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await logout();
      toast.info("Sesión cerrada");
    } catch {
      toast.warning("Se cerró la sesión en este dispositivo", {
        description: "No pudimos confirmar el cierre de sesión en el servidor.",
      });
    } finally {
      dispatch(sessionEnded());
      navigate("/login", { replace: true });
    }
  };
  return { logout: run, busy };
}

/** Scope line: "Alcance global" or the operator's IES by name. */
export function useScopeLabel() {
  const usuario = useUsuario();
  const iesId = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : null;
  const { nameOf } = useInstitutions(!!iesId);
  if (!usuario) return "";
  return iesId ? nameOf(iesId) : "Alcance global · todas las IES";
}

export function AccountPanel({ onNavigate }: { onNavigate?: () => void }) {
  const usuario = useUsuario();
  const scope = useScopeLabel();
  const [appearance, setAppearance] = useAppearance();
  const { logout: doLogout, busy } = useLogout();
  if (!usuario) return null;
  const options = (Object.keys(APPEARANCE_LABELS) as Appearance[]).map((value) => ({ value, label: APPEARANCE_LABELS[value] }));
  return (
    <div className="grid gap-4 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={usuario.nombre} size={48} />
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold">{usuario.nombre}</p>
          <p className="truncate text-[14px] text-muted">{usuario.email}</p>
          <p className="mt-0.5 text-[13px] text-muted">{ETIQUETA_ROL[usuario.rol]} · {scope}</p>
        </div>
      </div>
      <div>
        <p className="mb-2 text-[13px] font-semibold text-muted">Apariencia</p>
        <SegmentedControl label="Apariencia" size="sm" value={appearance} options={options} onChange={setAppearance} />
      </div>
      <div className="grid gap-0.5 border-t border-line pt-2">
        <Link to="/ayuda" onClick={onNavigate} className="menu-item"><CircleHelp size={18} aria-hidden className="text-muted" />Ayuda y soporte</Link>
        <button type="button" disabled={busy} onClick={doLogout} className="menu-item text-danger">
          <LogOut size={18} aria-hidden />{busy ? "Cerrando sesión…" : "Cerrar sesión"}
        </button>
      </div>
    </div>
  );
}

/** The header always exposes the account, even with the sidebar collapsed. */
export function AccountMenu() {
  const usuario = useUsuario();
  const [open, setOpen] = useState(false);
  if (!usuario) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={`Cuenta de ${usuario.nombre}`}
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-transparent p-1 text-left text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus) lg:max-w-52">
        <Avatar name={usuario.nombre} size={38} />
        <span className="hidden min-w-0 flex-1 lg:block">
          <span className="block truncate text-[15px] font-semibold">{usuario.nombre}</span>
          <span className="block truncate text-[13px] text-muted">{ETIQUETA_ROL[usuario.rol]}</span>
        </span>
        <ChevronDown size={16} className="hidden shrink-0 lg:block" aria-hidden />
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" sideOffset={10}
        className="popover-surface w-[min(340px,calc(100vw-24px))]">
        <AccountPanel onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
