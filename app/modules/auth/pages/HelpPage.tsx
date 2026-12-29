import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";

const link = "font-medium text-brand-blue underline underline-offset-4 hover:decoration-brand-green dark:text-sky-300";
const support = import.meta.env.VITE_SUPPORT_EMAIL?.trim();

export function HelpPage() {
  const navigate = useNavigate();
  const [modifier, setModifier] = useState("Ctrl");
  useEffect(() => {
    if (/Mac|iPhone|iPad|iPod/.test(navigator.platform)) setModifier("⌘");
  }, []);
  const shortcuts = [
    { label: "Buscar estudiantes, instituciones y acciones", keys: [modifier, "K"] },
    { label: "Búsqueda rápida fuera de campos de texto", keys: ["/"] },
    { label: "Mostrar u ocultar la barra lateral", keys: [modifier, "B"] },
    { label: "Cerrar paneles, diálogos o búsqueda", keys: ["Esc"] },
  ];

  return (
    <main className="min-h-dvh bg-white px-6 py-7 text-sm leading-relaxed text-neutral-600 sm:py-10 dark:bg-[#0b1622] dark:text-neutral-300">
      <div className="mx-auto max-w-xl space-y-7 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-neutral-900 [&_strong]:font-semibold [&_strong]:text-neutral-900 dark:[&_h1]:text-white dark:[&_h2]:text-white dark:[&_strong]:text-white dark:[&_header]:border-neutral-700">
        <header className="space-y-3 border-b border-neutral-200 pb-5">
          <div className="flex items-center justify-between">
            <Link to="/" className="inline-flex min-h-11 items-center text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
              onClick={(event) => {
                if (window.history.state?.idx > 0 && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                  event.preventDefault();
                  void navigate(-1);
                }
              }}>← Volver</Link>
            <img src="/imgs/sed-320.png" alt="Alcaldía de Barranquilla · Secretaría Distrital de Educación"
              width={320} height={190} className="h-14 w-auto dark:rounded-md dark:bg-white dark:p-1" />
          </div>
          <div>
            <h1 className="mb-1 text-2xl font-semibold tracking-tight text-neutral-950">¿Necesitas ayuda?</h1>
            <p>Guía rápida de acceso, gestión de fichas y navegación.</p>
          </div>
        </header>
        <section>
          <h2>¿Primera vez?</h2>
          <p>Si eres administrador o supervisor, en <Link to="/" className={link}>Inicio</Link> tienes la guía de primeros pasos. Si la ocultaste, pulsa «Ver primeros pasos».</p>
        </section>
        <section>
          <h2>Acceso a la cuenta</h2>
          <div className="space-y-2">
            <p><strong>Sin registro público.</strong> Ingresa con el correo institucional que te asignó el administrador.</p>
            <p><strong>¿Olvidaste tu contraseña?</strong> <Link className={link} to="/forgot-password">Solicita un enlace de recuperación</Link> por correo.</p>
            <p><strong>Cuenta inactiva o rol incorrecto.</strong> Pide el ajuste al administrador de la Secretaría.</p>
          </div>
        </section>
        <section>
          <h2>¿Dónde encuentro una ficha?</h2>
          <div className="space-y-2">
            <p><strong>Activos.</strong> En <Link className={link} to="/beneficiarios">Beneficiarios</Link> puedes consultar, registrar, cargar un Excel o cambiar estados según tus permisos.</p>
            <p><strong>Inactivos.</strong> En <Link className={link} to="/estudiantes">Estudiantes</Link> puedes consultar fichas y filtrar por estado.</p>
          </div>
        </section>
        <section>
          <h2>Atajos de teclado</h2>
          <dl className="divide-y divide-neutral-100 border-y border-neutral-200">
            {shortcuts.map(({ label, keys }) => (
              <div key={label} className="flex items-center justify-between gap-4 py-2">
                <dt>{label}</dt>
                <dd className="flex shrink-0 gap-1">
                  {keys.map((key) => <kbd key={key} className="min-w-6 rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-center font-mono text-xs">{key}</kbd>)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <footer>
          <strong>¿Sigues con problemas?</strong>{" "}
          {support ? <>Escribe a <a className={link} href={`mailto:${support}`}>{support}</a>.</>
            : "Contacta al administrador de la plataforma en la Secretaría Distrital de Educación."}
        </footer>
      </div>
    </main>
  );
}
