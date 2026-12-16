import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { ProgramStatsCards } from "~/modules/dashboard/ProgramStatsCards";
import { ETIQUETA_ROL } from "../features/auth/rbac";
import { useUsuario } from "../features/auth/session";

export function meta() {
  return [{ title: "Inicio | BDV" }];
}

function saludo(hora: number) {
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

export default function Home() {
  const user = useUsuario();
  const { nameOf } = useInstitutions();
  if (!user) return null;
  const alcance =
    user.alcance.tipo === "GLOBAL" ? "Todas las IES" : user.alcance.tipo === "IES" ? nameOf(user.alcance.iesId) : "Mis datos";

  return (
    <>
      <h1 className="text-2xl leading-tight sm:text-3xl">
        {saludo(new Date().getHours())}, {user.nombre}
      </h1>
      <p className="mt-1 text-sm text-muted">Secretaría de Educación de Barranquilla</p>

      <ProgramStatsCards />
      <section className="mt-6 max-w-3xl rounded-panel border border-line bg-surface p-6" aria-labelledby="mi-acceso">
        <h2 id="mi-acceso" className="text-ink">Mi acceso</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[140px_1fr]">
          <dt className="text-muted">Rol</dt>
          <dd>{ETIQUETA_ROL[user.rol]}</dd>
          <dt className="text-muted">Alcance</dt>
          <dd>{alcance}</dd>
        </dl>
      </section>
    </>
  );
}
