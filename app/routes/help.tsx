import { AuthLayout, BackToLogin } from "../features/auth/components/auth-layout";

export function meta() { return [{ title: "Ayuda | Beca de tu Vida" }]; }
export default function Help() {
  return <AuthLayout title="¿Necesitas ayuda?" description="Contactar soporte">
    <div className="login-form"><p className="login-intro">La atención de soporte estará disponible próximamente.</p><BackToLogin /></div>
  </AuthLayout>;
}
