import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { UserFormModal } from "../components/UserFormModal";
import { UserStatusModal } from "../components/UserStatusModal";
import { ROLE_LABELS, USER_STATUS_BADGES } from "../constants/userLabels";
import { USER_ROLES, type User, type UserPage, type UserRole, type UserStatus } from "../schemas/userSchemas";
import { userService } from "../services/userService";

const control = "rounded-[var(--radius-control)] border border-line bg-canvas px-3.5 py-2 text-sm text-ink focus:border-secondary focus:outline-none";

/** BDV-021: administración de usuarios, roles y alcance. Solo con el permiso `usuarios:gestionar`. */
export function UsersPage() {
  const me = useUsuario();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<UserRole | "">("");
  const [status, setStatus] = useState<UserStatus | "">("");
  const [result, setResult] = useState<UserPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<User | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<User | null>(null);
  const [iesNames, setIesNames] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    userService.listIes().then((list) => setIesNames(new Map(list.map((ies) => [ies.id, ies.name])))).catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      setResult(await userService.list({
        page, limit: 20, search: search.trim() || undefined, role: role || undefined, status: status || undefined,
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar los usuarios.");
    } finally { setLoading(false); }
  }, [page, search, role, status]);

  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [load]);

  function saved(message: string) {
    setFormOpen(false); setStatusTarget(null); setNotice(message); void load();
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1>Usuarios y permisos</h1>
          <p className="mt-1 text-sm text-muted">Crea cuentas, asigna rol e IES y controla el acceso a la plataforma.</p>
        </div>
        <button type="button" onClick={() => { setEditing(null); setFormOpen(true); }} className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 py-2.5 text-sm font-medium text-on-primary hover:opacity-90">
          <Plus className="h-4 w-4" /> Nuevo usuario
        </button>
      </header>

      <div className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-line bg-surface p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar por nombre o correo..." aria-label="Buscar usuarios" className={`${control} w-full pl-10`} />
        </div>
        <select value={role} onChange={(e) => { setRole(e.target.value as UserRole | ""); setPage(1); }} aria-label="Filtrar por rol" className={`${control} sm:w-44`}>
          <option value="">Todos los roles</option>
          {USER_ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value as UserStatus | ""); setPage(1); }} aria-label="Filtrar por estado" className={`${control} sm:w-40`}>
          <option value="">Todos los estados</option>
          <option value="ACTIVE">Activos</option>
          <option value="INACTIVE">Inactivos</option>
        </select>
      </div>

      {notice && <p className="form-success" role="status">{notice}</p>}
      {error && <div role="alert" className="rounded-[var(--radius-control)] border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-risk-high">{error}</div>}

      <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs text-muted uppercase">
            <tr><th className="px-4 py-3">Nombre</th><th className="px-4 py-3">Rol</th><th className="px-4 py-3">IES</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Acciones</th></tr>
          </thead>
          <tbody>
            {loading && !result ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">Cargando usuarios…</td></tr>
            ) : result?.data.length ? result.data.map((user) => {
              const self = user.id === me?.id;
              const student = user.role === "STUDENT";
              return (
                <tr key={user.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3"><p className="font-medium">{user.name}{self && <span className="ml-1 text-xs text-muted">(tú)</span>}</p><p className="text-xs text-muted">{user.email}</p></td>
                  <td className="px-4 py-3">{ROLE_LABELS[user.role]}</td>
                  <td className="px-4 py-3">{user.iesId ? <span className="block max-w-[180px] truncate text-xs" title={user.iesId}>{iesNames.get(user.iesId) ?? user.iesId}</span> : "—"}</td>
                  <td className="px-4 py-3"><StatusBadge status={user.status} options={USER_STATUS_BADGES} /></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {student ? <span className="text-xs text-muted">Se gestiona con su beneficiario</span> : <>
                      <button type="button" onClick={() => { setEditing(user); setFormOpen(true); }} className="px-2 py-1 font-medium text-secondary hover:underline">Editar</button>
                      {!self && <button type="button" onClick={() => setStatusTarget(user)} className="px-2 py-1 font-medium text-secondary hover:underline">{user.status === "ACTIVE" ? "Desactivar" : "Activar"}</button>}
                    </>}
                  </td>
                </tr>
              );
            }) : (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No hay usuarios con esos filtros.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {result && result.meta.totalPages > 1 && (
        <nav aria-label="Paginación" className="flex items-center justify-between text-sm">
          <span className="text-muted">Página {result.meta.page} de {result.meta.totalPages} · {result.meta.total} usuarios</span>
          <div className="flex gap-2">
            <button type="button" disabled={!result.meta.hasPrev} onClick={() => setPage((p) => p - 1)} className="rounded-[var(--radius-control)] border border-line px-3 py-1.5 disabled:opacity-50">Anterior</button>
            <button type="button" disabled={!result.meta.hasNext} onClick={() => setPage((p) => p + 1)} className="rounded-[var(--radius-control)] border border-line px-3 py-1.5 disabled:opacity-50">Siguiente</button>
          </div>
        </nav>
      )}

      <UserFormModal isOpen={formOpen} user={editing} isSelf={editing?.id === me?.id} onClose={() => setFormOpen(false)} onSaved={saved} />
      <UserStatusModal user={statusTarget} onClose={() => setStatusTarget(null)} onSaved={saved} />
    </section>
  );
}
