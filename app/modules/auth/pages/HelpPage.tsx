import { Link } from "react-router";
import { AuthLayout } from "~/layouts/auth-layout";
import { BackToLogin } from "~/features/auth/components/auth-form";

const SHORTCUTS = [
  ["Ctrl K  ·  ⌘ K", "Buscar estudiantes, instituciones, programas y acciones"],
  ["/", "Abrir la búsqueda cuando no estás escribiendo"],
  ["Ctrl B  ·  ⌘ B", "Contraer o expandir la barra lateral"],
  ["Esc", "Cerrar hojas, diálogos y la búsqueda"],
];

/** Access help that works without a session: no invented contact data, only real paths. */
export function HelpPage() {
  return (
    // Same centered light layout as Login: no illustration, one column.
    <AuthLayout centered title="¿Necesitas ayuda?" description="Respuestas rápidas para ingresar y usar la plataforma.">
      <div className="login-form grid gap-5">
        <section>
          <h2 className="help-title">No puedo ingresar</h2>
          <ul className="help-list">
            <li>Usa el correo institucional con el que el administrador creó tu cuenta. No hay registro público.</li>
            <li>Si olvidaste la contraseña, <Link to="/forgot-password" className="text-link">recupérala aquí</Link>: te llegará un enlace al correo.</li>
            <li>Si la cuenta aparece inactiva o mal configurada, solo el administrador de la Secretaría puede reactivarla o corregir tu rol e institución.</li>
          </ul>
        </section>
        <section>
          <h2 className="help-title">¿Dónde encuentro una ficha?</h2>
          <ul className="help-list">
            <li>En <Link to="/beneficiarios" className="text-link">Beneficiarios</Link> encontrarás a quienes están activos. Si tienes permiso, puedes registrarlos individualmente, cargar un Excel o cambiar su estado.</li>
            <li>En <Link to="/estudiantes" className="text-link">Estudiantes</Link> puedes consultar las fichas de quienes están inactivos y filtrar por estado. La aplicación no permite reactivarlos.</li>
          </ul>
        </section>
        <section>
          <h2 className="help-title">Atajos de teclado</h2>
          <dl className="help-shortcuts">
            {SHORTCUTS.map(([keys, action]) => (
              <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{action}</dd></div>
            ))}
          </dl>
        </section>
        <section>
          <h2 className="help-title">Soporte</h2>
          <p className="login-intro">Para errores o solicitudes de acceso, comunícate con el administrador de la plataforma en la Secretaría Distrital de Educación.</p>
        </section>
        <BackToLogin />
      </div>
    </AuthLayout>
  );
}
