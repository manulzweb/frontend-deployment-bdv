import { Eye, EyeOff, GraduationCap, LockKeyhole, Mail } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";

/**
 * Shell of every access screen (login, OTP, forgot/reset password, help).
 * Phones: the illustration is a short hero and the form panel overlaps it with a rounded top.
 * From 900px: two columns — the illustration as a rounded card on the left, the form on the right.
 */
export function AuthLayout({ title, description, children, centered = false }: { centered?: boolean; title: string; description?: string; children: ReactNode }) {
  return (
    <main className={centered ? "access access-centered" : "access"}>
      {!centered && <section className="access-hero" aria-label="Beca de tu Vida">
        <picture>
          <source media="(max-width: 700px)" srcSet="/imgs/magdalena-small.webp" />
          <img src="/imgs/magdalena.webp" alt="" width={1536} height={1024} fetchPriority="high" decoding="async" />
        </picture>
        <p className="access-wordmark">
          <GraduationCap aria-hidden strokeWidth={1.9} />
          Beca de tu Vida
        </p>
      </section>}

      <div className="access-panel">
        <div className="access-content">
          <img className="access-logo" src="/imgs/sed-320.png" width={320} height={190}
            alt="Alcaldía de Barranquilla · Secretaría Distrital de Educación" />
          <header className="access-header">
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </header>
          {children}
        </div>
        <footer className="access-footer">Secretaría Distrital de Educación de Barranquilla · 2026 ©</footer>
      </div>
    </main>
  );
}

/** Text field with a leading icon; the focus ring lives on the whole wrapper. */
function Field({ id, label, icon, children, trailing }: { id: string; label: string; icon: ReactNode; children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="field">
      {label && <label className="field-label" htmlFor={id}>{label}</label>}
      <div className="field-control">
        <span className="field-icon" aria-hidden>{icon}</span>
        {children}
        {trailing}
      </div>
    </div>
  );
}

export function EmailField({ value, onChange, id = "email", readOnly = false }: { value: string; onChange: (value: string) => void; id?: string; readOnly?: boolean }) {
  return (
    <Field id={id} label="Correo institucional" icon={<Mail size={18} strokeWidth={1.8} />}>
      <input id={id} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off"
        spellCheck={false} enterKeyHint="next" placeholder="nombre@institucion.edu.co"
        value={value} onChange={(event) => onChange(event.target.value)} readOnly={readOnly} required />
    </Field>
  );
}

export function PasswordField({ id, label, value, onChange, autoComplete = "current-password" }: { id: string; label: string; value: string; onChange: (value: string) => void; autoComplete?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field id={id} label={label} icon={<LockKeyhole size={18} strokeWidth={1.8} />}
      trailing={
        <button type="button" className="field-toggle" aria-label={shown ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-controls={id} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff size={19} strokeWidth={1.8} aria-hidden /> : <Eye size={19} strokeWidth={1.8} aria-hidden />}
        </button>
      }>
      <input id={id} type={shown ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off"
        spellCheck={false} enterKeyHint="go" placeholder="Ingresa tu contraseña"
        value={value} onChange={(event) => onChange(event.target.value)} required />
    </Field>
  );
}

export function BackToLogin() { return <p className="login-help"><Link to="/login">Volver a iniciar sesión</Link></p>; }
