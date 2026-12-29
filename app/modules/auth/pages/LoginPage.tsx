import { toast } from "sonner";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { login } from "~/features/auth/auth";
import { puedeNavegar } from "~/features/auth/rbac";
import { loginFormSchema } from "~/features/auth/schemas";
import { AuthLayout } from "~/layouts/auth-layout";
import { PasswordField, EmailField } from "~/features/auth/components/auth-form";

export function LoginPage() {
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string } | null;
  // Solo rutas internas del panel: evita redirecciones abiertas.
  const destino = state?.from?.startsWith("/") && !state.from.startsWith("//") ? state.from : "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setErrors({});
    const form = loginFormSchema.safeParse({ email, password, rememberMe: keepSignedIn });
    if (!form.success) {
      const found: typeof errors = {};
      for (const issue of form.error.issues) {
        const field = issue.path[0] === "email" || issue.path[0] === "password" ? issue.path[0] : "form";
        found[field] ??= issue.message;
      }
      setErrors(found);
      return;
    }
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
    <AuthLayout centered title="Iniciar sesión" description="Ingresa tus datos para acceder a la plataforma.">
      <form className="login-form" onSubmit={submit} noValidate aria-busy={loading}>
        <EmailField value={email} onChange={setEmail} error={errors.email} />
        <PasswordField id="login-password" label="Contraseña" value={password} onChange={setPassword} error={errors.password} />

        <div className="preferences">
          <label className="remember">
            <input type="checkbox" checked={keepSignedIn} onChange={(event) => setKeepSignedIn(event.target.checked)} />
            <span>Mantener sesión</span>
          </label>
          <Link to="/forgot-password" className="text-link">Olvidaste tu contraseña?</Link>
        </div>

        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}

        <button className="submit-button" type="submit" disabled={loading}>
          {loading
            ? <><LoaderCircle className="spin" size={19} aria-hidden />Ingresando…</>
            : <>Ingresar<ArrowRight className="submit-arrow" size={19} aria-hidden /></>}
        </button>

        <p className="login-help">¿Necesitas ayuda? <Link to="/ayuda" className="text-link">Ver ayuda</Link></p>
      </form>
    </AuthLayout>
  );
}
