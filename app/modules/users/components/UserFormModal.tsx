import { useRemembered } from "~/shared/useRemembered";
import { forgetDraft } from "~/shared/draftMemory";
import { AuthError } from "~/features/auth/auth";
import { toast } from "sonner";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "~/shared/components/Modal";
import { Button } from "~/shared/ui/primitives";
import { ROLE_LABELS } from "../constants/userLabels";
import {
  ASSIGNABLE_ROLES,
  buildUpdatePayload,
  createUserFormSchema,
  fieldErrors,
  updateUserFormSchema,
  type AssignableRole,
  type IesOption,
  type User,
} from "../schemas/userSchemas";
import { userService } from "../services/userService";

interface Props {
  isOpen: boolean;
  user: User | null;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface Fields { email: string; name: string; role: AssignableRole; iesId: string; reason: string }

const input = "input";
const label = "field-label";

export function UserFormModal({ isOpen, user, isSelf, onClose, onSaved }: Props) {
  const editing = user !== null;
  const memoryKey = `user:${user?.id ?? "new"}`;
  const [{ email, name, role, iesId, reason }, setFields] = useRemembered<Fields>(memoryKey, {
    email: user?.email ?? "",
    name: user?.name ?? "",
    role: user && user.role !== "STUDENT" ? user.role : "IES_OPERATOR",
    iesId: user?.iesId ?? "",
    reason: "",
  });
  const set = (change: Partial<Fields>) => setFields((current) => ({ ...current, ...change }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [iesOptions, setIesOptions] = useState<IesOption[]>([]);
  const [iesError, setIesError] = useState("");
  const [iesLoading, setIesLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || role !== "IES_OPERATOR" || iesOptions.length > 0) return;
    let active = true;
    setIesLoading(true);
    userService.listIes().then((items) => {
      if (!active) return;
      setIesOptions(items);
      setIesError("");
    }).catch((cause: unknown) => {
      if (!active) return;
      setIesError(cause instanceof Error ? cause.message : "No se pudo cargar el listado de instituciones.");
    }).finally(() => {
      if (active) setIesLoading(false);
    });
    return () => { active = false; };
  }, [isOpen, role, iesOptions.length]);

  useEffect(() => {
    if (isOpen) setErrors({});
  }, [isOpen, user]);

  const submitting = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setErrors({});
    try {
      if (!user) {
        const parsed = createUserFormSchema.safeParse({ email, name, role, iesId });
        if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
        setBusy(true);
        await userService.create(parsed.data);
        forgetDraft(memoryKey);
        onSaved(`Usuario creado. ${parsed.data.email} recibirá un enlace para definir su contraseña.`);
      } else {
        const parsed = updateUserFormSchema.safeParse({ name, role, iesId, reason });
        if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
        const payload = buildUpdatePayload(user, parsed.data);
        if (!payload) { toast.error("No hay cambios para guardar."); return; }
        setBusy(true);
        await userService.update(user.id, payload);
        forgetDraft(memoryKey);
        onSaved("Usuario actualizado.");
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "No se pudo guardar el usuario.";
      if (cause instanceof AuthError && cause.status === 409) toast.error("La cuenta entra en conflicto con un registro existente. Verifica el correo y los datos de la cuenta.");
      else if (cause instanceof AuthError && [400, 422].includes(cause.status)) toast.error("El servidor rechazó los datos. Revisa los campos de la cuenta.");
      else toast.error(message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { if (!busy) onClose(); }}
      title={editing ? "Editar usuario" : "Nuevo usuario"}
      description={editing ? "Actualiza los datos de la cuenta. Los cambios quedan registrados en la bitácora." : "La persona recibirá un correo para definir su contraseña."}
      closeDisabled={busy}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => { forgetDraft(memoryKey); onClose(); }} disabled={busy}>Cancelar</Button>
          <Button type="submit" form="user-form" className="w-full sm:w-auto" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
        </div>
      }
    >
      <form id="user-form" onSubmit={submit} noValidate className="grid gap-4">
        <div className="min-w-0">
          <label htmlFor="user-email" className={label}>Correo</label>
          <input id="user-email" type="email" value={email} onChange={(e) => set({ email: e.target.value })} disabled={editing || busy} className={input} aria-invalid={!!errors.email} autoComplete="email" />
          {errors.email ? <p className="field-error">{errors.email}</p> : <p className="field-hint">Se usará para el acceso y la recuperación de contraseña.</p>}
        </div>
        <div className="min-w-0">
          <label htmlFor="user-name" className={label}>Nombre</label>
          <input id="user-name" value={name} onChange={(e) => set({ name: e.target.value })} disabled={busy} className={input} aria-invalid={!!errors.name} autoComplete="name" />
          {errors.name && <p className="field-error">{errors.name}</p>}
        </div>
        <div className="min-w-0">
          <label htmlFor="user-role" className={label}>Rol</label>
          <select id="user-role" value={role} onChange={(e) => set({ role: e.target.value as AssignableRole })} disabled={isSelf || busy} className={input}>
            {ASSIGNABLE_ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
          </select>
          {isSelf && <p className="field-hint">No puedes cambiar tu propio rol. Otro administrador debe hacerlo.</p>}
          {errors.role && <p className="field-error">{errors.role}</p>}
        </div>
        {role === "IES_OPERATOR" && (
          <div className="min-w-0">
            <label htmlFor="user-ies" className={label}>Institución asignada</label>
            <select id="user-ies" value={iesId} onChange={(e) => set({ iesId: e.target.value })} disabled={isSelf || busy || iesLoading} className={input} aria-invalid={!!errors.iesId}>
              <option value="">{iesLoading ? "Cargando instituciones…" : "Selecciona una institución"}</option>
              {iesOptions.map((ies) => (
                <option key={ies.id} value={ies.id} disabled={ies.status !== "ACTIVE" && ies.id !== iesId}>
                  {ies.name}{ies.status !== "ACTIVE" ? " (no activa)" : ""}
                </option>
              ))}
            </select>
            {iesError && <p className="field-error">{iesError}</p>}
            {errors.iesId && <p className="field-error">{errors.iesId}</p>}
            {!iesError && !errors.iesId && <p className="field-hint">El operador solo podrá gestionar información de esta institución.</p>}
          </div>
        )}
        {editing && (
          <div className="min-w-0">
            <label htmlFor="user-reason" className={label}>Motivo del cambio</label>
            <textarea id="user-reason" value={reason} onChange={(e) => set({ reason: e.target.value })} rows={3} disabled={busy} className={`${input} min-h-[96px] py-2.5`} aria-invalid={!!errors.reason} placeholder="Describe por qué se realiza el cambio" />
            {errors.reason ? <p className="field-error">{errors.reason}</p> : <p className="field-hint">Este motivo queda registrado en la bitácora.</p>}
          </div>
        )}
      </form>
    </Modal>
  );
}
