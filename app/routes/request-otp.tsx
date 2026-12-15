import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { requestOtp, verifyOtp } from "../features/auth/pending-endpoints";
import { AuthLayout, BackToLogin, EmailField } from "../features/auth/components/auth-layout";

export function meta() { return [{ title: "Acceder con código | Beca de tu Vida" }]; }
export default function RequestOtp() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (!sent) { await requestOtp(email); setSent(true); }
      else { await verifyOtp(email, code); navigate("/app", { replace: true }); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo completar la solicitud."); }
    finally { setBusy(false); }
  }
  return <AuthLayout title="Acceder con código" description="Recibe un código de acceso en tu correo institucional.">
    <form className="login-form" onSubmit={submit}>
      <EmailField value={email} onChange={setEmail} />
      {sent && <><label className="login-label field-label" htmlFor="otp-code">Código de acceso</label><div className="login-input-wrap"><input id="otp-code" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required /></div></>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="submit-button" disabled={busy}>{sent ? "Verificar código" : "Enviar código"}</button>
      <BackToLogin />
    </form>
  </AuthLayout>;
}
