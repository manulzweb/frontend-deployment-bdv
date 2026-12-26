import { toast } from "sonner";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { CircleHelp, LogOut } from "lucide-react";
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

export function AccountPanel({ onNavigate, showLogout = true }: { onNavigate?: () => void; showLogout?: boolean }) {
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
        {showLogout && <button type="button" disabled={busy} onClick={doLogout} className="menu-item text-danger">
          <LogOut size={18} aria-hidden />{busy ? "Cerrando sesión…" : "Cerrar sesión"}
        </button>}
      </div>
    </div>
  );
}

/** Compact account control: avatar that opens the account panel. */
export function AccountMenu({ compact = false, sidebar = false }: { compact?: boolean; sidebar?: boolean }) {
  const usuario = useUsuario();
  const [open, setOpen] = useState(false);
  if (!usuario) return null;
  const side = sidebar ? (compact ? "right" : "top") : "bottom";
  const align = sidebar ? (compact ? "end" : "start") : "end";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={`Cuenta de ${usuario.nombre}`}
        className={compact ? "grid size-11 place-items-center rounded-full border-0 bg-transparent font-normal p-0 transition-colors hover:bg-primary-soft" :
          "flex h-auto w-full min-w-0 items-center justify-start gap-3 rounded-[18px] border-0 bg-transparent font-normal p-2 text-left whitespace-normal transition-colors hover:bg-primary-soft"}>
        <Avatar name={usuario.nombre} size={38} />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{usuario.nombre}</span>
            <span className="block truncate text-[13px] text-muted">{ETIQUETA_ROL[usuario.rol]}</span>
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent side={side} align={align} sideOffset={10}
        className="popover-surface w-[min(340px,calc(100vw-24px))]">
        <AccountPanel showLogout={!sidebar} onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
