import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "~/shared/components/Modal";
import { fieldErrors, statusChangeSchema, type User } from "../schemas/userSchemas";
import { userService } from "../services/userService";

interface Props {
  user: User | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Activa o desactiva una cuenta. Desactivar bloquea el ingreso y cierra sus sesiones. */
export function UserStatusModal({ user, onClose, onSaved }: Props) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(""); setError(""); }, [user]);
  if (!user) return null;
  const activate = user.status === "INACTIVE";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const parsed = statusChangeSchema.safeParse({ reason });
    if (!parsed.success) { setError(fieldErrors(parsed.error).reason ?? "Motivo inválido."); return; }
    setBusy(true); setError("");
    try {
      await userService.setStatus(user.id, activate ? "ACTIVE" : "INACTIVE", parsed.data.reason);
      onSaved(activate ? "Usuario activado." : "Usuario desactivado. Sus sesiones abiertas se cerraron.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cambiar el estado.");
    } finally { setBusy(false); }
  }

  return (
    <Modal isOpen onClose={onClose} title={activate ? "Activar usuario" : "Desactivar usuario"}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm">
          {activate ? "La cuenta podrá iniciar sesión de nuevo." : "La cuenta no podrá iniciar sesión y se cerrarán sus sesiones abiertas."}{" "}
          <strong>{user.name}</strong> ({user.email})
        </p>
        <div>
          <label htmlFor="status-reason" className="mb-1 block text-[13px] font-bold">Motivo</label>
          <textarea id="status-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="w-full rounded-[var(--radius-control)] border border-line bg-canvas px-3.5 py-2 text-sm focus:border-secondary focus:outline-none" />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-[var(--radius-control)] border border-line px-4 py-2 text-sm">Cancelar</button>
          <button type="submit" disabled={busy} className={`rounded-[var(--radius-control)] px-4 py-2 text-sm font-medium disabled:opacity-60 ${activate ? "bg-primary text-on-primary" : "bg-danger-solid text-white"}`}>
            {activate ? "Activar" : "Desactivar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
