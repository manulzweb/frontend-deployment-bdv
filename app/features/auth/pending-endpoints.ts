// El contrato entregado solo define login, token, me y logout.
// Estas operaciones permanecen explícitamente pendientes hasta recibir sus endpoints.
export async function requestOtp(_email: string): Promise<void> {
  throw new Error("El endpoint para enviar códigos de acceso aún no está definido en el contrato.");
}
export async function verifyOtp(_email: string, _code: string): Promise<void> {
  throw new Error("El endpoint para verificar códigos de acceso aún no está definido en el contrato.");
}
export async function requestPasswordReset(_email: string): Promise<void> {
  throw new Error("El endpoint de recuperación de contraseña aún no está definido en el contrato.");
}
export async function resetPassword(_token: string, _password: string): Promise<void> {
  throw new Error("El endpoint para cambiar la contraseña aún no está definido en el contrato.");
}
