import { useState, type ReactNode } from "react";
import { Link } from "react-router";

export function AuthLayout({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <main className="alternative-login-page">
    <div className="alternative-login-content">
      <div className="ant-card-body auth-content">
        <header className="alternative-brand"><img src="/imgs/logo_sed.png" alt="Alcaldía de Barranquilla · Secretaría Distrital de Educación" /><span>Beca de tu Vida</span></header>
        <h1>{title}</h1>
        {description && <p className="alternative-intro">{description}</p>}
        {children}
      </div>
    </div>
    <footer>Secretaría Distrital de Educación de Barranquilla · 2026 ©</footer>
  </main>;
}

export function EmailField({ value, onChange, id = "email" }: { value: string; onChange: (value: string) => void; id?: string }) {
  return <div className="login-input-wrap">
    <img src="/imgs/user.svg" alt="" /><input id={id} type="email" aria-label="Correo institucional" autoComplete="email" placeholder="Ingresa tu email" value={value} onChange={(event) => onChange(event.target.value)} required />
  </div>;
}

export function PasswordField({ id, label, value, onChange, autoComplete = "current-password" }: { id: string; label: string; value: string; onChange: (value: string) => void; autoComplete?: string }) {
  const [shown, setShown] = useState(false);
  return <>{label && <label className="login-label field-label" htmlFor={id}>{label}</label>}<div className="login-input-wrap">
    <img src="/imgs/shield.svg" alt="" />
    <input id={id} type={shown ? "text" : "password"} autoComplete={autoComplete} placeholder="Ingresa tu contraseña" value={value} onChange={(event) => onChange(event.target.value)} required />
    <button type="button" className="show-password" aria-label={shown ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={shown} onClick={() => setShown(!shown)}>
      {shown ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A11.5 11.5 0 0 1 12 6c6.5 0 10 6 10 6a15 15 0 0 1-3.1 3.5M6.1 7.6C3.4 9.3 2 12 2 12s3.5 6 10 6c1.6 0 3-.4 4.2-1"/><path d="M10 10a3 3 0 0 0 4 4"/></svg>}
    </button>
  </div></>;
}

export function BackToLogin() { return <p className="login-help"><Link to="/login">Volver a iniciar sesión</Link></p>; }
