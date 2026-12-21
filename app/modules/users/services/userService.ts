import { apiFetch, AuthError } from "~/features/auth/auth";
import type { z } from "zod";
import {
  iesPageSchema, userPageSchema, userQuerySchema, userSchema, type IesOption,
  type CreateUserPayload, type UpdateUserPayload, type User, type UserPage, type UserQuery, type UserStatus,
} from "../schemas/userSchemas";

async function parse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new AuthError("La respuesta del servidor no tiene el formato esperado.", 0, "respuesta_invalida");
  return result.data;
}

/** Ruta relativa a la base `/api/v1` del backend (BDV-021). */
export const USERS_PATH = "/users";

const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

export const userService = {
  /** IES para asignar a un operador (máximo 100; el backend pagina igual que /users). */
  async listIes(): Promise<IesOption[]> {
    return (await parse(await apiFetch("/ies?limit=100"), iesPageSchema)).data;
  },
  async list(query: UserQuery = {}, signal?: AbortSignal): Promise<UserPage> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(userQuerySchema.parse(query))) {
      if (value !== undefined) params.set(key, String(value));
    }
    return parse(await apiFetch(`${USERS_PATH}?${params}`, { signal }), userPageSchema);
  },
  async get(id: string): Promise<User> {
    return parse(await apiFetch(`${USERS_PATH}/${encodeURIComponent(id)}`), userSchema);
  },
  async create(payload: CreateUserPayload): Promise<User> {
    return parse(await apiFetch(USERS_PATH, json("POST", payload)), userSchema);
  },
  async update(id: string, payload: UpdateUserPayload): Promise<User> {
    return parse(await apiFetch(`${USERS_PATH}/${encodeURIComponent(id)}`, json("PATCH", payload)), userSchema);
  },
  /** INACTIVE bloquea el ingreso y cierra las sesiones abiertas; exige un motivo (auditoría). */
  async setStatus(id: string, status: UserStatus, reason: string): Promise<User> {
    return parse(await apiFetch(`${USERS_PATH}/${encodeURIComponent(id)}/status`, json("PATCH", { status, reason })), userSchema);
  },
};
