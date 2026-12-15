// El backend inspeccionado no define endpoints públicos de acceso por código.
// Estas operaciones permanecen pendientes hasta recibir su contrato.
export async function requestOtp(_email: string): Promise<void> {
  throw new Error("El endpoint para enviar códigos de acceso aún no está definido en el contrato.");
}
export async function verifyOtp(_email: string, _code: string): Promise<void> {
  throw new Error("El endpoint para verificar códigos de acceso aún no está definido en el contrato.");
}
