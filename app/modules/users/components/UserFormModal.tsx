import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "~/shared/components/Modal";
import { ROLE_LABELS } from "../constants/userLabels";
import {
  ASSIGNABLE_ROLES, buildUpdatePayload, createUserFormSchema, fieldErrors, updateUserFormSchema,
  type AssignableRole, type IesOption, type User,
} from "../schemas/userSchemas";
import { userService } from "../services/userService";

interface Props {
  isOpen: boolean;
  user: User | null;
  /** Nadie cambia su propio rol: otro administrador debe hacerlo. */
  isSelf: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const input = "w-full rounded-[var(--radius-control)] border border-line bg-canvas px-3.5 py-2 text-sm text-ink focus:border-secondary focus:outline-none disabled:opacity-60";
const label = "mb-1 block text-[13px] font-bold";

export function UserFormModal({ isOpen, user, isSelf, onClose, onSaved }: Props) {
  const editing = user !== null;
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<AssignableRole>("IES_OPERATOR");
  const [iesId, setIesId] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [iesOptions, setIesOptions] = useState<IesOption[]>([]);
  const [iesError, setIesError] = useState("");

  useEffect(() => {
    if (!isOpen || role !== "IES_OPERATOR" || iesOptions.length) return;
    userService.listIes().then(setIesOptions).catch(() => setIesError("No se pudo cargar el listado de IES."));
  }, [isOpen, role, iesOptions.length]);

  useEffect(() => {
    if (!isOpen) return;
    setEmail(user?.email ?? "");
    setName(user?.name ?? "");
    setRole(user && user.role !== "STUDENT" ? user.role : "IES_OPERATOR");
    setIesId(user?.iesId ?? "");
    setReason("");
    setErrors({});
  }, [isOpen, user]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    try {
      if (!user) {
        const parsed = createUserFormSchema.safeParse({ email, name, role, iesId });
        if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
        setBusy(true);
        await userService.create(parsed.data);
        onSaved(`Usuario creado. ${parsed.data.email} recibirá un enlace para definir su contraseña.`);
      } else {
        const parsed = updateUserFormSchema.safeParse({ name, role, iesId, reason });
        if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
        const payload = buildUpdatePayload(user, parsed.data);
        if (!payload) { setErrors({ form: "No hay cambios para guardar." }); return; }
        setBusy(true);
        await userService.update(user.id, payload);
        onSaved("Usuario actualizado.");
      }
    } catch (cause) {
      setErrors({ form: cause instanceof Error ? cause.message : "No se pudo guardar el usuario." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editing ? "Editar usuario" : "Nuevo usuario"}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label htmlFor="user-email" className={label}>Correo</label>
          <input id="user-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={editing} className={input} aria-invalid={!!errors.email} />
          {errors.email && <p className="form-error">{errors.email}</p>}
        </div>
        <div>
          <label htmlFor="user-name" className={label}>Nombre</label>
          <input id="user-name" value={name} onChange={(e) => setName(e.target.value)} className={input} aria-invalid={!!errors.name} />
          {errors.name && <p className="form-error">{errors.name}</p>}
        </div>
        <div>
          <label htmlFor="user-role" className={label}>Rol</label>
          <select id="user-role" value={role} onChange={(e) => setRole(e.target.value as AssignableRole)} disabled={isSelf} className={input}>
            {ASSIGNABLE_ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
          </select>
          {isSelf && <p className="mt-1 text-xs text-muted">No puedes cambiar tu propio rol.</p>}
        </div>
        {role === "IES_OPERATOR" && (
          <div>
            <label htmlFor="user-ies" className={label}>IES asignada</label>
            <select id="user-ies" value={iesId} onChange={(e) => setIesId(e.target.value)} disabled={isSelf} className={input} aria-invalid={!!errors.iesId}>
              <option value="">Selecciona una IES</option>
              {iesOptions.map((ies) => (
                <option key={ies.id} value={ies.id} disabled={ies.status !== "ACTIVE" && ies.id !== iesId}>
                  {ies.name}{ies.status !== "ACTIVE" ? " (no activa)" : ""}
                </option>
              ))}
            </select>
            {iesError && <p className="form-error">{iesError}</p>}
            {errors.iesId && <p className="form-error">{errors.iesId}</p>}
          </div>
        )}
        {editing && (
          <div>
            <label htmlFor="user-reason" className={label}>Motivo del cambio</label>
            <textarea id="user-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className={input} aria-invalid={!!errors.reason} />
            {errors.reason && <p className="form-error">{errors.reason}</p>}
          </div>
        )}
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        {errors.role && <p className="form-error" role="alert">{errors.role}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-[var(--radius-control)] border border-line px-4 py-2 text-sm">Cancelar</button>
          <button type="submit" disabled={busy} className="rounded-[var(--radius-control)] bg-primary px-4 py-2 text-sm font-medium text-on-primary disabled:opacity-60">
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
