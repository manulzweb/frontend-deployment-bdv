/** Sustituto de `env.ts` en Jest (ver moduleNameMapper en jest.config.cjs). */
export function apiUrlConfigurada(): string {
  return process.env.VITE_API_URL ?? "";
}
