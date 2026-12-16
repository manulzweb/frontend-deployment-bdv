/**
 * Variables de entorno del frontend: único módulo que lee `import.meta.env`.
 * En las pruebas (Vitest) se cambian con `vi.stubEnv`.
 */
export function apiUrlConfigurada(): string {
  return (import.meta.env.VITE_API_URL as string | undefined) ?? "";
}
