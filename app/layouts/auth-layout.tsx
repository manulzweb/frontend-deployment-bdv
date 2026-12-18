import { GraduationCap } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Shell of every access screen (login, OTP, forgot/reset password, help).
 * Phones: the illustration is a short hero and the form panel overlaps it with a rounded top.
 * From 900px: two columns — the illustration as a rounded card on the left, the form on the right.
 */
export function AuthLayout({ title, description, children, centered = false }: { centered?: boolean; title: string; description?: string; children: ReactNode }) {
  return (
    <main className={centered ? "access access-centered" : "access"}>
      {!centered && <section className="access-hero" aria-label="Beca de tu Vida">
        <picture>
          <source media="(max-width: 700px)" srcSet="/imgs/magdalena-small.webp" />
          <img src="/imgs/magdalena.webp" alt="" width={1536} height={1024} fetchPriority="high" decoding="async" />
        </picture>
        <p className="access-wordmark">
          <GraduationCap aria-hidden strokeWidth={1.9} />
          Beca de tu Vida
        </p>
      </section>}

      <div className="access-panel">
        <div className="access-content">
          <img className="access-logo" src="/imgs/sed-320.png" width={320} height={190}
            alt="Alcaldía de Barranquilla · Secretaría Distrital de Educación" />
          <header className="access-header">
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </header>
          {children}
        </div>
        <footer className="access-footer">Secretaría Distrital de Educación de Barranquilla · 2026 ©</footer>
      </div>
    </main>
  );
}
