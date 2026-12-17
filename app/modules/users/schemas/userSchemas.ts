import { z } from "zod";

/**
 * Contrato de `/api/v1/users` (BDV-021, backend `develop`).
 * Las respuestas se validan con Zod antes de llegar a la interfaz.
 */

export const USER_ROLES = ["ADMIN", "SUPERVISOR", "IES_OPERATOR", "STUDENT"] as const;
/** Roles que un administrador puede asignar; las cuentas de estudiante nacen con su beneficiario. */
export const ASSIGNABLE_ROLES = ["ADMIN", "SUPERVISOR", "IES_OPERATOR"] as const;
export const USER_STATUSES = ["ACTIVE", "INACTIVE"] as const;

export const userRoleSchema = z.enum(USER_ROLES);
export const assignableRoleSchema = z.enum(ASSIGNABLE_ROLES);
export const userStatusSchema = z.enum(USER_STATUSES);

export type UserRole = z.infer<typeof userRoleSchema>;
export type AssignableRole = z.infer<typeof assignableRoleSchema>;
export type UserStatus = z.infer<typeof userStatusSchema>;

export const userSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  name: z.string(),
  role: userRoleSchema,
  status: userStatusSchema,
  iesId: z.string().nullable(),
  studentId: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type User = z.infer<typeof userSchema>;

export const userPageSchema = z.object({
  data: z.array(userSchema),
  meta: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    hasNext: z.boolean(),
    hasPrev: z.boolean(),
  }),
});
export type UserPage = z.infer<typeof userPageSchema>;

/** IES elegibles para un operador (`GET /api/v1/ies`, misma forma de página). */
export const iesOptionSchema = z.object({ id: z.string().min(1), name: z.string(), status: z.string() });
export type IesOption = z.infer<typeof iesOptionSchema>;
export const iesPageSchema = z.object({ data: z.array(iesOptionSchema) });

export const userQuerySchema = z.object({
  staffOnly: z.literal("true").optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  role: userRoleSchema.optional(),
  status: userStatusSchema.optional(),
  iesId: z.string().trim().min(1).max(100).optional(),
  search: z.string().trim().min(1).max(150).optional(),
});
export type UserQuery = z.input<typeof userQuerySchema>;

const nameSchema = z.string().trim().min(1, "El nombre es obligatorio.").max(150, "Máximo 150 caracteres.");
const iesIdSchema = z.string().trim().max(100, "Máximo 100 caracteres.");
export const reasonSchema = z.string().trim().min(5, "El motivo debe tener al menos 5 caracteres.").max(500, "Máximo 500 caracteres.");

/**
 * Regla del backend: el operador pertenece a una IES; los roles de la Secretaría a ninguna.
 * El formulario oculta la IES para esos roles, así que aquí se descarta (null) en vez de fallar.
 */
function scopeIssue(role: AssignableRole, iesId: string): string | null {
  return role === "IES_OPERATOR" && !iesId ? "El operador debe estar vinculado a una IES." : null;
}

export const createUserFormSchema = z.object({
  email: z.string().trim().toLowerCase().max(254, "Máximo 254 caracteres.").pipe(z.email("Ingresa un correo válido.")),
  name: nameSchema,
  role: assignableRoleSchema,
  iesId: iesIdSchema,
}).superRefine((v, ctx) => {
  const issue = scopeIssue(v.role, v.iesId);
  if (issue) ctx.addIssue({ code: "custom", message: issue, path: ["iesId"] });
}).transform((v) => ({ email: v.email, name: v.name, role: v.role, iesId: v.role === "IES_OPERATOR" ? v.iesId : null }));
export type CreateUserPayload = z.output<typeof createUserFormSchema>;

export const updateUserFormSchema = z.object({
  name: nameSchema,
  role: assignableRoleSchema,
  iesId: iesIdSchema,
  reason: reasonSchema,
}).superRefine((v, ctx) => {
  const issue = scopeIssue(v.role, v.iesId);
  if (issue) ctx.addIssue({ code: "custom", message: issue, path: ["iesId"] });
});
export type UpdateUserForm = z.input<typeof updateUserFormSchema>;

export interface UpdateUserPayload { name?: string; role?: AssignableRole; iesId?: string | null; reason: string }

/** Solo envía los campos que cambiaron; el backend exige al menos uno y un motivo. */
export function buildUpdatePayload(user: User, form: z.output<typeof updateUserFormSchema>): UpdateUserPayload | null {
  const payload: UpdateUserPayload = { reason: form.reason };
  const iesId = form.role === "IES_OPERATOR" ? form.iesId : null;
  if (form.name !== user.name) payload.name = form.name;
  if (form.role !== user.role) payload.role = form.role;
  if (iesId !== user.iesId) payload.iesId = iesId;
  return Object.keys(payload).length > 1 ? payload : null;
}

export const statusChangeSchema = z.object({ reason: reasonSchema });

/** Primer mensaje de error por campo, listo para mostrar en el formulario. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}
