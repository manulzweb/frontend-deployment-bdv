import { toast } from "~/shared/ui/BecasToast";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { login } from "../features/auth/auth";
import { puedeNavegar } from "../features/auth/rbac";
import { loginFormSchema } from "../features/auth/schemas";
import { AuthLayout, PasswordField, EmailField } from "../features/auth/components/auth-layout";

export function meta() { return [{ title: "Iniciar sesión | Beca de tu Vida" }]; }

export default function Login() {
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string } | null;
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
      toast.success("Sesión iniciada");
      // Vuelve a la ruta pedida solo si este usuario puede verla; si no, al Inicio.
      navigate(puedeNavegar(usuario, destino) ? destino : "/", { replace: true });
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "No fue posible iniciar sesión."); }
    finally { setLoading(false); }
  }

  return (
    <AuthLayout title="Iniciar sesión" description="Ingresa tus datos para acceder a la plataforma.">
      <form className="login-form" onSubmit={submit} noValidate aria-busy={loading}>
        <EmailField value={email} onChange={setEmail} />
        <PasswordField id="login-password" label="Contraseña" value={password} onChange={setPassword} />

        <div className="preferences">
          <label className="remember">
            <input type="checkbox" checked={keepSignedIn} onChange={(event) => setKeepSignedIn(event.target.checked)} />
            <span>Mantener sesión</span>
          </label>
          <Link to="/forgot-password" className="text-link">¿Olvidaste tu contraseña?</Link>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button className="submit-button" type="submit" disabled={loading}>
          {loading
            ? <><LoaderCircle className="spin" size={19} aria-hidden />Ingresando…</>
            : <>Ingresar<ArrowRight className="submit-arrow" size={19} aria-hidden /></>}
        </button>

        <p className="login-help">¿Necesitas ayuda? <Link to="/help" className="text-link">Ver ayuda</Link></p>
      </form>
    </AuthLayout>
  );
}
