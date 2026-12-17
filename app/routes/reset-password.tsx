import { toast } from "~/shared/ui/BecasToast";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { passwordChecks, passwordScore, validPassword, resetPassword } from "../features/auth/auth";
import { AuthLayout, BackToLogin, PasswordField } from "../features/auth/components/auth-layout";

export function meta() { return [{ title: "Cambiar contraseña | Beca de tu Vida" }]; }
export default function ResetPassword() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  // Better Auth redirige con ?error=INVALID_TOKEN si el enlace venció o ya se usó.
  const linkError = params.get("error");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const score = passwordScore(password);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !validPassword(password) || password !== confirmation) return;
    setBusy(true);
    try {
      await resetPassword(token, password);
      toast.success("Contraseña actualizada", { description: "Inicia sesión con tu nueva contraseña." });
      navigate("/login", { replace: true });
    }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "No se pudo cambiar la contraseña."); }
    finally { setBusy(false); }
  }
  return <AuthLayout title="Cambiar contraseña" description="Crea una contraseña segura para tu cuenta.">
    <form className="login-form" onSubmit={submit}>
      {!token && <p className="form-error" role="alert">{linkError ? "El enlace de recuperación es inválido, ya fue utilizado o ha expirado. Solicita uno nuevo." : "El enlace de recuperación no es válido."}</p>}
      <PasswordField id="new-password" label="Nueva contraseña" value={password} onChange={setPassword} autoComplete="new-password" />
      <div className="strength-meter" role="meter" aria-label="Seguridad de la contraseña" aria-valuemin={0} aria-valuemax={5} aria-valuenow={score}><span style={{ width: `${score * 20}%` }} data-score={score} /></div>
      <p className="strength-label">Seguridad: {score <= 1 ? "muy baja" : score <= 2 ? "baja" : score <= 3 ? "media" : score <= 4 ? "alta" : "muy alta"}</p>
      <ul className="password-rules">
        <li data-valid={passwordChecks.length(password)}>Mínimo 8 caracteres</li>
        <li data-valid={passwordChecks.upper(password)}>Una mayúscula</li>
        <li data-valid={passwordChecks.lower(password)}>Una minúscula</li>
        <li data-valid={passwordChecks.number(password)}>Un número</li>
        <li data-valid={passwordChecks.symbol(password)}>Un símbolo</li>
      </ul>
      <PasswordField id="confirm-password" label="Confirmar contraseña" value={confirmation} onChange={setConfirmation} autoComplete="new-password" />
      {confirmation && password !== confirmation && <p className="form-error" role="alert">Las contraseñas no coinciden.</p>}
      <button className="submit-button" disabled={busy || !token || !validPassword(password) || password !== confirmation}>Cambiar contraseña</button>
      <BackToLogin />
    </form>
  </AuthLayout>;
}
