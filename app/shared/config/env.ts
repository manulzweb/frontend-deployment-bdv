/**
 * Variables de entorno del frontend. Es el único módulo que lee `import.meta.env`:
 * en las pruebas (Jest) se reemplaza por `env.jest.ts`, que lee `process.env`.
 */
export function apiUrlConfigurada(): string {
  return (import.meta.env.VITE_API_URL as string | undefined) ?? "";
}
