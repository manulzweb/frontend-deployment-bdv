import { toast } from "sonner";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { requestOtp, verifyOtp } from "~/features/auth/pending-endpoints";
import { AuthLayout } from "~/layouts/auth-layout";
import { BackToLogin, EmailField } from "~/features/auth/components/auth-form";

export function RequestOtpPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    try {
      if (!sent) {
        await requestOtp(email);
        setSent(true);
        toast.info("Revisa tu correo para consultar el código de acceso.");
      } else {
        await verifyOtp(email, code);
        toast.success("Sesión iniciada");
        navigate("/", { replace: true });
      }
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "No se pudo completar la solicitud."); }
    finally { setBusy(false); }
  }
  return <AuthLayout title="Acceder con código" description="Recibe un código de acceso en tu correo institucional.">
    <form className="login-form" onSubmit={submit} noValidate aria-busy={busy}>
      <EmailField value={email} onChange={setEmail} readOnly={sent || busy} />
      {sent && <div className="field"><label className="field-label" htmlFor="otp-code">Código de acceso</label><div className="field-control"><input id="otp-code" type="text" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done" className="otp-input" autoFocus value={code} onChange={(event) => setCode(event.target.value)} required /></div></div>}
      <button className="submit-button" type="submit" disabled={busy}>{sent ? "Verificar código" : "Enviar código"}</button>
      <BackToLogin />
    </form>
  </AuthLayout>;
}
