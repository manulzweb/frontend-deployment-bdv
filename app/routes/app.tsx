import { ETIQUETA_ROL } from "../features/auth/rbac";
import { useUsuario } from "../features/auth/session";

export function meta() { return [{ title: "Inicio | Beca de tu Vida" }]; }

export default function AppHome() {
  const user = useUsuario();
  if (!user) return null;
  const alcance = user.alcance.tipo === "GLOBAL" ? "Todas las IES" : user.alcance.tipo === "IES" ? `IES ${user.alcance.iesId}` : "Mis datos";
  return (
    <section className="mx-auto max-w-4xl space-y-4 p-6">
      <h1>Hola, {user.nombre}</h1>
      <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-6">
        <h2 className="text-ink">Mi acceso</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[140px_1fr]">
          <dt className="text-muted">Rol</dt><dd>{ETIQUETA_ROL[user.rol]}</dd>
          <dt className="text-muted">Alcance</dt><dd>{alcance}</dd>
          <dt className="text-muted">Permisos</dt>
          <dd><ul className="flex flex-wrap gap-1.5">{user.permisos.map((p) => <li key={p} className="rounded-full border border-line px-2 py-0.5 text-xs">{p}</li>)}</ul></dd>
        </dl>
      </div>
    </section>
  );
}
