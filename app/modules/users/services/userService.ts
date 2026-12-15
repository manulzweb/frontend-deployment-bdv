import { apiFetch, AuthError } from "~/features/auth/auth";
import type { z } from "zod";
import {
  userPageSchema, userQuerySchema, userSchema,
  type CreateUserPayload, type UpdateUserPayload, type User, type UserPage, type UserQuery,
} from "../schemas/userSchemas";

async function parse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new AuthError("La respuesta del servidor no tiene el formato esperado.", 0, "respuesta_invalida");
  return result.data;
}

/** HU-21 monta el módulo bajo el prefijo global `/api` con versión URI `v1`. */
export const USERS_PATH = "/api/v1/users";

const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

export const userService = {
  async list(query: UserQuery = {}): Promise<UserPage> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(userQuerySchema.parse(query))) {
      if (value !== undefined) params.set(key, String(value));
    }
    return parse(await apiFetch(`${USERS_PATH}?${params}`), userPageSchema);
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
  async setActive(id: string, active: boolean, reason: string): Promise<User> {
    const action = active ? "activate" : "deactivate";
    return parse(await apiFetch(`${USERS_PATH}/${encodeURIComponent(id)}/${action}`, json("POST", { reason })), userSchema);
  },
};
