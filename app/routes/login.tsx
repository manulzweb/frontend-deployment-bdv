import { useState } from "react";
import { Form, redirect } from "react-router";

export function meta() {
  return [{ title: "Iniciar sesión | BDV" }];
}

export function action() {
  return redirect("/");
}

export default function Login() {
  const [showPassword, setShowPassword] = useState(false);
  const field = "flex h-[52px] items-center gap-[11px] rounded-control border border-line px-[15px] focus-within:border-secondary";
  const input = "min-w-0 flex-1 text-sm placeholder:text-muted";

  return (
    <div className="grid min-h-dvh grid-rows-[1fr_auto] bg-surface px-6">
      <main className="grid place-items-center pt-10 pb-6">
        <Form method="post" noValidate className="w-full max-w-[400px]">
          <div className="flex items-start justify-between gap-2 border-b border-line pb-6">
            <img
              src="/login/city-hall-logo.png"
              width={188}
              height={69}
              alt="Alcaldía de Barranquilla"
              className="h-auto min-w-0"
            />
            <p className="pt-2 text-right font-display text-sm font-semibold text-muted">Beca de tu Vida</p>
          </div>

          <h1 className="mt-8">Iniciar sesión</h1>
          <p className="mt-2 text-muted">Ingresa tus datos para acceder a la plataforma.</p>

          <label htmlFor="login-email" className="mt-8 mb-2 block text-[13px] font-bold">Correo institucional</label>
          <div className={field}>
            <img src="/login/email.svg" alt="" className="shrink-0" />
            <input id="login-email" type="email" autoComplete="off" placeholder="gestor@barranquilla.gov.co" className={`${input} placeholder:text-ink`} />
          </div>

          <div className="mt-[22px] flex flex-wrap items-center justify-between gap-x-2">
            <label htmlFor="login-password" className="text-[13px] font-bold">Contraseña</label>
            <button type="button" disabled className="text-xs font-bold">¿Olvidaste tu contraseña?</button>
          </div>
          <div className={field}>
            <img src="/login/password.svg" alt="" className="shrink-0" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="off"
              placeholder="Ingresa tu contraseña"
              className={input}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              className="shrink-0 cursor-pointer p-1"
            >
              <img src="/login/show-password.svg" alt="" />
            </button>
          </div>

          <label className="mt-[19px] flex w-fit cursor-pointer items-center gap-[9px] text-[13px]">
            <span className="relative grid size-4 shrink-0 place-items-center">
              <input
                type="checkbox"
                defaultChecked
                className="peer absolute inset-0 size-4 cursor-pointer appearance-none rounded-[2px] border border-current checked:border-brand-green checked:bg-brand-green"
              />
              <img src="/login/checkmark.svg" alt="" className="pointer-events-none relative invisible peer-checked:visible" />
            </span>
            Mantener mi sesión iniciada
          </label>

          <button type="submit" className="mt-2 h-[52px] w-full cursor-pointer rounded-control bg-primary text-sm font-bold text-on-primary hover:opacity-90">
            Ingresar
          </button>

          <p className="mt-6 text-center text-[13px] text-muted">
            ¿Necesitas ayuda?{" "}
            <button type="button" disabled className="font-bold text-secondary">Contactar soporte</button>
          </p>
        </Form>
      </main>

      <footer className="pt-3 pb-6 text-center text-[13px] text-muted">
        Secretaría Distrital de Educación de Barranquilla · 2026
      </footer>
    </div>
  );
}
