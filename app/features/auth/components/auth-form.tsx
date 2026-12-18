import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";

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
