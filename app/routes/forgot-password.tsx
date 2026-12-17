import { toast } from "~/shared/ui/BecasToast";
import { useState, type FormEvent } from "react";
import { requestPasswordReset } from "../features/auth/auth";
import { forgotPasswordFormSchema } from "../features/auth/schemas";
import { AuthLayout, BackToLogin, EmailField } from "../features/auth/components/auth-layout";

export function meta() { return [{ title: "Recuperar contraseña | Beca de tu Vida" }]; }
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = forgotPasswordFormSchema.safeParse({ email });
    if (!form.success) { setError(form.error.issues[0]?.message ?? "Correo inválido."); return; }
    setBusy(true);
    try {
      await requestPasswordReset(form.data.email);
      toast.info("Solicitud recibida", {
        description: "Si el correo está registrado, recibirás un enlace para cambiar tu contraseña.",
      });
    }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "No se pudo solicitar la recuperación."); }
    finally { setBusy(false); }
  }
  return <AuthLayout title="Recuperar contraseña" description="Ingresa tu correo institucional para recibir un enlace de recuperación.">
    <form className="login-form" onSubmit={submit}>
      <EmailField value={email} onChange={setEmail} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="submit-button" disabled={busy}>Enviar correo</button>
      <BackToLogin />
    </form>
  </AuthLayout>;
}
