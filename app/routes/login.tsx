import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { login } from "../features/auth/auth";
import { puedeNavegar } from "../features/auth/rbac";
import { loginFormSchema } from "../features/auth/schemas";
import { AuthLayout, PasswordField } from "../features/auth/components/auth-layout";

export function meta() { return [{ title: "Iniciar sesión | Beca de tu Vida" }]; }

export default function Login() {
  const navigate = useNavigate();
  const state = useLocation().state as { passwordReset?: boolean; from?: string } | null;
  const passwordReset = Boolean(state?.passwordReset);
  // Solo rutas internas del panel: evita redirecciones abiertas.
  const destino = state?.from?.startsWith("/") && !state.from.startsWith("//") ? state.from : "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = loginFormSchema.safeParse({ email, password, rememberMe: keepSignedIn });
    if (!form.success) { setError(form.error.issues[0]?.message ?? "Datos inválidos."); return; }
    setLoading(true);
    try {
      const usuario = await login(form.data.email, form.data.password, form.data.rememberMe);
      // Vuelve a la ruta pedida solo si este usuario puede verla; si no, al Inicio.
      navigate(puedeNavegar(usuario, destino) ? destino : "/", { replace: true });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No fue posible iniciar sesión."); }
    finally { setLoading(false); }
  }

  return <AuthLayout title="Iniciar sesión" description="Ingresa tus datos para acceder a la plataforma.">
      <form className="alternative-login-form" onSubmit={submit}>
        <div className="alternative-fields">
          <div className="login-input-wrap"><img src="/imgs/user.svg" alt="" /><input type="email" aria-label="Correo institucional" autoComplete="email" placeholder="Ingresa tu email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
          <PasswordField id="login-password" label="" value={password} onChange={setPassword} />
        </div>
        <div className="alternative-recovery"><Link to="/forgot-password">¿Olvidaste tu contraseña?</Link></div>
        <label className="remember-label"><input type="checkbox" checked={keepSignedIn} onChange={(event) => setKeepSignedIn(event.target.checked)} /><span className="custom-checkbox"><img src="/imgs/check.svg" alt="" /></span><span>Mantener mi sesión iniciada</span></label>
        {passwordReset && !error && <p className="form-success" role="status">Tu contraseña se cambió correctamente. Inicia sesión con la nueva contraseña.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="submit-button" type="submit" disabled={loading}>Ingresar</button>
        <p className="login-help">¿Necesitas ayuda? <Link to="/help">Contactar soporte</Link></p>
      </form>
  </AuthLayout>;
}
