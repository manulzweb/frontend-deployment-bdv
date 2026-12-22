import { toast } from "sonner";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { requestPasswordReset } from "~/features/auth/auth";
import { forgotPasswordFormSchema } from "~/features/auth/schemas";
import { AuthLayout } from "~/layouts/auth-layout";
import { BackToLogin, EmailField } from "~/features/auth/components/auth-form";

export function ForgotPasswordPage() {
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
  // Same centered light layout as Login: no illustration, one column.
  return <AuthLayout centered title="Recuperar contraseña" description="Ingresa tu correo institucional para recibir un enlace de recuperación.">
    <form className="login-form" onSubmit={submit} noValidate aria-busy={busy}>
      <EmailField value={email} onChange={setEmail} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="submit-button" type="submit" disabled={busy}>
        {busy
          ? <><LoaderCircle className="spin" size={19} aria-hidden />Enviando…</>
          : <>Enviar correo<ArrowRight className="submit-arrow" size={19} aria-hidden /></>}
      </button>
      <BackToLogin />
    </form>
  </AuthLayout>;
}
