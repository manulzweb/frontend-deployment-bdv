import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Shield, SlidersHorizontal, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Avatar, Button, EmptyState, ErrorState, PageHeader, SearchField, Skeleton, StatusDot, Surface } from "~/shared/ui/primitives";
import { ROLE_LABELS, USER_STATUS_BADGES } from "../constants/userLabels";
import { type User, type UserPage, type UserRole, type UserStatus } from "../schemas/userSchemas";
import { userService } from "../services/userService";

const UserFormModal = lazy(() => import("../components/UserFormModal").then(m => ({ default: m.UserFormModal })));

const ROLE_ORDER: UserRole[] = ["ADMIN", "SUPERVISOR", "IES_OPERATOR"];

function statusTone(status: UserStatus): "success" | "neutral" {
  return status === "ACTIVE" ? "success" : "neutral";
}

export function UsersPage() {
  const me = useUsuario();
  const canManage = !!me?.permisos.includes("usuarios:gestionar");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [role, setRole] = useState<UserRole | "">("");
  const [status, setStatus] = useState<UserStatus | "">("");
  const [iesId, setIesId] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [result, setResult] = useState<UserPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<User | null>(null);
  const [formOpen, setFormOpen] = useState<boolean | null>(null);
  const [statusTarget, setStatusTarget] = useState<User | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [statusReasonError, setStatusReasonError] = useState("");
  const { institutions, nameOf } = useInstitutions(canManage);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const pending = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setLoading(true);
    setError("");
    try {
      const data = await userService.list({
        page,
        limit: 20,
        staffOnly: "true",
        search: debouncedSearch || undefined,
        role: role || undefined,
        status: status || undefined,
        iesId: iesId || undefined,
      }, signal);
      if (signal.aborted) return;
      setResult(data);
    } catch (cause) {
      if (signal.aborted) return;
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar los usuarios.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [page, debouncedSearch, role, status, iesId]);

  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  const rows = useMemo(() => result?.data.filter(user => ROLE_ORDER.includes(user.role)) ?? [], [result]);
  const groups = useMemo(() => {
    const map = new Map<UserRole, User[]>();
    for (const user of rows) {
      const list = map.get(user.role) ?? [];
      list.push(user);
      map.set(user.role, list);
    }
    return ROLE_ORDER.filter((r) => map.has(r)).map((r) => ({ role: r, items: map.get(r)! }));
  }, [rows]);

  const activeFilters = [debouncedSearch, role, status, iesId].filter(Boolean).length;

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(user: User) {
    setEditing(user);
    setFormOpen(true);
  }
  function onSaved(message: string) {
    setFormOpen(false);
    setStatusTarget(null);
    setStatusReason("");
    setStatusReasonError("");
    toast.success(message);
    void load();
  }

  async function confirmStatusChange() {
    if (!statusTarget) return;
    const reason = statusReason.trim();
    if (reason.length < 5) {
      const msg = "El motivo debe tener al menos 5 caracteres.";
      setStatusReasonError(msg);
      throw new Error(msg);
    }
    if (reason.length > 500) {
      const msg = "El motivo no puede superar 500 caracteres.";
      setStatusReasonError(msg);
      throw new Error(msg);
    }
    setStatusReasonError("");
    const activate = statusTarget.status === "INACTIVE";
    await userService.setStatus(statusTarget.id, activate ? "ACTIVE" : "INACTIVE", reason);
    toast.success(activate ? "Usuario activado." : "Usuario desactivado. Sus sesiones abiertas se cerraron.");
    setStatusTarget(null);
    setStatusReason("");
    await load();
  }

  if (!canManage) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Usuarios y permisos" subtitle="Gestiona cuentas, roles y acceso a la plataforma." />
        <Surface className="p-0">
          <EmptyState icon={<Shield size={24} />} title="No tienes acceso a esta sección" description="La gestión de usuarios requiere el permiso correspondiente." />
        </Surface>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Usuarios y permisos"
        subtitle="Crea cuentas, asigna roles y controla el acceso a la plataforma."
        actions={<Button onClick={openCreate}><Plus size={18} /> Nuevo usuario</Button>}
      />

      <Surface className="p-4 sm:p-5">
        <div className="grid min-w-0 grid-cols-1 items-end gap-3 md:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_180px_160px_210px]">
          <div className="flex min-w-0 items-center gap-2 md:col-span-3 xl:col-span-1">
            <SearchField
              className="flex-1"
              label="Buscar usuarios"
              placeholder="Buscar por nombre o correo…"
              maxLength={150}
              value={search}
              onChange={(value) => { setSearch(value); setPage(1); }}
            />
            <button type="button" className="btn btn-secondary px-3 md:hidden" aria-expanded={filtersOpen} aria-controls="user-filters"
              aria-label={`Filtros${activeFilters ? `, ${activeFilters} activos` : ""}`} onClick={() => setFiltersOpen((open) => !open)}>
              <SlidersHorizontal size={18} aria-hidden />{activeFilters > 0 && <span className="tnum">{activeFilters}</span>}
            </button>
          </div>
          {/* Phones show the selects on demand; tablet/desktop place them in the grid. */}
          <div id="user-filters" className={`${filtersOpen ? "grid" : "hidden"} gap-3 sm:grid-cols-3 md:contents`}>
          <label className="grid min-w-0 gap-1.5">
            <span className="field-label mb-0">Rol</span>
            <select className="input" value={role} onChange={(e) => { setRole(e.target.value as UserRole | ""); setPage(1); }}>
              <option value="">Todos los roles</option>
              {ROLE_ORDER.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5">
            <span className="field-label mb-0">Estado</span>
            <select className="input" value={status} onChange={(e) => { setStatus(e.target.value as UserStatus | ""); setPage(1); }}>
              <option value="">Todos los estados</option>
              <option value="ACTIVE">Activos</option>
              <option value="INACTIVE">Inactivos</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5">
            <span className="field-label mb-0">Institución</span>
            <select className="input" value={iesId} onChange={(e) => { setIesId(e.target.value); setPage(1); }}>
              <option value="">Todas las instituciones</option>
              {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
            </select>
          </label>
          </div>
        </div>
        {activeFilters > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <span>{activeFilters} filtro{activeFilters === 1 ? "" : "s"} activo{activeFilters === 1 ? "" : "s"}.</span>
            <button type="button" className="font-semibold text-secondary underline underline-offset-2" onClick={() => { setSearch(""); setDebouncedSearch(""); setRole(""); setStatus(""); setIesId(""); setPage(1); }}>
              Limpiar filtros
            </button>
          </div>
        )}
      </Surface>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      <Surface className="@container overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
          <div>
            <p className="text-[15px] font-semibold text-ink">Cuentas</p>
            <p className="text-[13px] text-muted">{result ? `${result.meta.total} usuario${result.meta.total === 1 ? "" : "s"}` : "Cargando…"}</p>
          </div>
        </div>

        {loading && !result ? (
          <div className="grid gap-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<UserRound size={24} />}
            title="No se encontraron usuarios"
            description={activeFilters > 0 ? "Prueba ajustando la búsqueda o los filtros." : "Crea la primera cuenta para empezar."}
            action={activeFilters > 0 ? <Button variant="secondary" onClick={() => { setSearch(""); setDebouncedSearch(""); setRole(""); setStatus(""); setIesId(""); setPage(1); }}>Limpiar filtros</Button> : <Button onClick={openCreate}><Plus size={18} /> Nuevo usuario</Button>}
          />
        ) : (
          <>
            <div className="grid gap-4 p-4 sm:px-5 @min-[700px]:hidden">
              {groups.map((group) => (
                <section key={group.role} className="grid gap-2">
                  <p className="section-label px-1">{ROLE_LABELS[group.role]}</p>
                  <div className="list-group">
                    {group.items.map((user) => {
                      const self = user.id === me?.id;
                      return (
                        <div key={user.id} className="flex items-start gap-3 px-4 py-3">
                          <Avatar name={user.name} size={40} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-[15px] font-semibold text-ink">{user.name}{self && <span className="ml-1 text-[12px] font-normal text-muted">(tú)</span>}</p>
                                <p className="truncate text-[13px] text-muted">{user.email}</p>
                              </div>
                              <StatusDot tone={statusTone(user.status)}>{user.status === "ACTIVE" ? "Activo" : "Inactivo"}</StatusDot>
                            </div>
                            <p className="mt-1 text-[13px] text-muted">{user.iesId ? nameOf(user.iesId) : "Sin institución asociada"}</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <button type="button" onClick={() => openEdit(user)} className="min-h-10 rounded-[10px] px-2 text-[13px] font-semibold text-secondary hover:bg-secondary-soft">Editar</button>
                              {!self && (
                                <button type="button" onClick={() => { setStatusTarget(user); setStatusReason(""); setStatusReasonError(""); }} className="min-h-10 rounded-[10px] px-2 text-[13px] font-semibold text-secondary hover:bg-secondary-soft">
                                  {user.status === "ACTIVE" ? "Desactivar" : "Activar"}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            <div className="hidden overflow-x-auto @min-[700px]:block">
              <table className="w-full table-fixed text-left text-sm">
                <thead className="bg-surface-2 text-[13px] font-semibold text-muted">
                  <tr>
                    <th className="w-[29%] px-4 py-3 sm:px-5">Nombre</th>
                    <th className="w-[16%] px-3 py-3">Rol</th>
                    <th className="w-[22%] px-3 py-3">Institución</th>
                    <th className="w-[12%] px-3 py-3">Estado</th>
                    <th className="w-[21%] px-4 py-3 text-right sm:px-5">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((user) => {
                    const self = user.id === me?.id;
                    return (
                      <tr key={user.id} className="border-t border-line align-middle text-ink">
                        <td className="px-4 py-3 sm:px-5">
                          <div className="flex items-center gap-3">
                            <Avatar name={user.name} size={38} />
                            <div className="min-w-0">
                              <p className="truncate text-[15px] font-medium text-ink">{user.name}{self && <span className="ml-1 text-[12px] font-normal text-muted">(tú)</span>}</p>
                              <p className="truncate text-[13px] text-muted">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-[14px] wrap-anywhere">{ROLE_LABELS[user.role]}</td>
                        <td className="truncate px-3 py-3 text-[14px] text-muted" title={user.iesId ? nameOf(user.iesId) : undefined}>{user.iesId ? nameOf(user.iesId) : "—"}</td>
                        <td className="px-3 py-3"><StatusBadge status={user.status} options={USER_STATUS_BADGES} /></td>
                        <td className="px-4 py-3 text-right sm:px-5">
                          <div className="flex flex-wrap justify-end gap-1 @min-[1000px]:grid @min-[1000px]:grid-cols-[max-content_6rem]">
                            <button type="button" onClick={() => openEdit(user)} className="min-h-10 rounded-[10px] px-3 text-[13px] font-semibold text-secondary hover:bg-secondary-soft">Editar</button>
                            {!self && (
                              <button type="button" onClick={() => { setStatusTarget(user); setStatusReason(""); setStatusReasonError(""); }} className="min-h-10 rounded-[10px] px-3 text-[13px] font-semibold text-secondary hover:bg-secondary-soft">
                                {user.status === "ACTIVE" ? "Desactivar" : "Activar"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-4 text-[14px] sm:px-5">
          <span className="text-muted">
            {result ? `Página ${result.meta.page} de ${Math.max(1, result.meta.totalPages)} · ${result.meta.total} usuarios` : "—"}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" disabled={loading || !result?.meta.hasPrev} onClick={() => setPage((p) => Math.max(1, p - 1))}>Anterior</Button>
            <Button variant="secondary" disabled={loading || !result?.meta.hasNext} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
          </div>
        </div>
      </Surface>

      {formOpen !== null && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
        <UserFormModal isOpen={formOpen} user={editing} isSelf={editing?.id === me?.id} onClose={() => setFormOpen(false)} onSaved={onSaved} />
      </Suspense>}

      <ConfirmationDialog
        open={!!statusTarget}
        onOpenChange={(open) => { if (!open) { setStatusTarget(null); setStatusReasonError(""); } }}
        title={statusTarget?.status === "INACTIVE" ? "Activar usuario" : "Desactivar usuario"}
        description={statusTarget ? (
          statusTarget.status === "INACTIVE"
            ? `${statusTarget.name} podrá iniciar sesión de nuevo.`
            : `${statusTarget.name} no podrá iniciar sesión y se cerrarán sus sesiones abiertas.`
        ) : undefined}
        confirmLabel={statusTarget?.status === "INACTIVE" ? "Activar" : "Desactivar"}
        tone={statusTarget?.status === "INACTIVE" ? "primary" : "danger"}
        onConfirm={confirmStatusChange}
      >
        <label className="grid gap-1.5">
          <span className="field-label mb-0">Motivo</span>
          <textarea
            className="input min-h-[96px] py-2.5"
            value={statusReason}
            onChange={(e) => { setStatusReason(e.target.value); if (statusReasonError) setStatusReasonError(""); }}
            placeholder="Describe el motivo del cambio"
            maxLength={500}
            aria-invalid={!!statusReasonError}
          />
          {statusReasonError ? <span className="field-error">{statusReasonError}</span> : <span className="field-hint">Este motivo queda registrado en la bitácora.</span>}
        </label>
      </ConfirmationDialog>
    </div>
  );
}
