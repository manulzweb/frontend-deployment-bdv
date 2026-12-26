import { z } from "zod";

/**
 * Esquemas Zod del contrato de autenticación del backend (`develop`, rutas `/api/v1/auth/*`).
 *
 * `GET /api/v1/auth/me` responde en inglés (`role`, `scope`, `permissions`) con los roles
 * ADMIN | SUPERVISOR | IES_OPERATOR | STUDENT. Se valida y se normaliza al modelo interno
 * (`Usuario`). Los permisos desconocidos se descartan: lo que no se reconoce no se concede.
 */

export const ROLES = ["ADMIN", "SUPERVISOR", "OPERADOR", "ESTUDIANTE"] as const;
export const rolSchema = z.enum(ROLES);
export type Rol = z.infer<typeof rolSchema>;

export const PERMISOS = [
  "beneficio:revertir", "ies:configurar", "modelo:configurar", "estudiantes:consultar", "estudiantes:gestionar",
  "ficha:registrar", "ficha:revisar", "periodo:cierre:solicitar",
  "periodo:cierre:aprobar", "periodo:reabrir", "promocion:ejecutar",
  "promocion:aprobar-excepcion", "autorreporte:diligenciar", "autorreporte:configurar",
  "plan:editar", "plan:actividades:registrar", "plan:aprobar",
  "evidencia:cargar", "reportes:ver", "exportar", "bitacora:ver",
  "usuarios:gestionar", "bienestar:ver", "bienestar:registrar",
] as const;
export const permisoSchema = z.enum(PERMISOS);
export type Permiso = z.infer<typeof permisoSchema>;

/** Permiso del backend → permiso interno. */
export const PERMISO_DESDE_INGLES: Record<string, Permiso> = {
  "ies:configure": "ies:configurar",
  "grading-model:configure": "modelo:configurar",
  "benefit:reverse": "beneficio:revertir",
  "students:view": "estudiantes:consultar",
  "students:manage": "estudiantes:gestionar",
  "tracking-record:create": "ficha:registrar",
  "tracking-record:review": "ficha:revisar",
  "period-closure:request": "periodo:cierre:solicitar",
  "period-closure:approve": "periodo:cierre:aprobar",
  "period:reopen": "periodo:reabrir",
  "promotion:run": "promocion:ejecutar",
  "promotion:approve-exception": "promocion:aprobar-excepcion",
  "self-report:configure": "autorreporte:configurar",
  "self-report:fill": "autorreporte:diligenciar",
  "plan:edit": "plan:editar",
  "plan:activities:record": "plan:actividades:registrar",
  "plan:approve": "plan:aprobar",
  "evidence:upload": "evidencia:cargar",
  "reports:view": "reportes:ver",
  "export": "exportar",
  "audit-log:view": "bitacora:ver",
  "users:manage": "usuarios:gestionar",
  "wellbeing:view": "bienestar:ver",
  "wellbeing:record": "bienestar:registrar",
};

const ROL_DESDE_INGLES: Record<string, Rol> = {
  ADMIN: "ADMIN",
  SUPERVISOR: "SUPERVISOR",
  IES_OPERATOR: "OPERADOR",
  STUDENT: "ESTUDIANTE",
};

const id = z.string().min(1);

export const alcanceSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("GLOBAL") }),
  z.object({ tipo: z.literal("IES"), iesId: id }),
  // El backend permite estudiantes aún sin IES asociada.
  z.object({ tipo: z.literal("ESTUDIANTE"), estudianteId: id, iesId: id.nullable() }),
]);
export type Alcance = z.infer<typeof alcanceSchema>;

export interface Usuario {
  id: string;
  sesionId: string;
  email: string;
  nombre: string;
  rol: Rol;
  alcance: Alcance;
  permisos: Permiso[];
}

function permisosConocidos(valores: string[], traducir: (valor: string) => string | undefined): Permiso[] {
  const conocidos = new Set<Permiso>();
  for (const valor of valores) {
    const resultado = permisoSchema.safeParse(traducir(valor));
    if (resultado.success) conocidos.add(resultado.data);
  }
  return [...conocidos];
}

const scopeInglesSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("GLOBAL") }),
  z.object({ type: z.literal("IES"), iesId: id }),
  z.object({ type: z.literal("STUDENT"), studentId: id, iesId: id.nullable() }),
]).transform((s): Alcance => {
  if (s.type === "GLOBAL") return { tipo: "GLOBAL" };
  if (s.type === "IES") return { tipo: "IES", iesId: s.iesId };
  return { tipo: "ESTUDIANTE", estudianteId: s.studentId, iesId: s.iesId };
});

/** Respuesta de `GET /api/v1/auth/me`. */
const usuarioBackendSchema = z.object({
  id,
  sessionId: id,
  email: z.string(),
  name: z.string(),
  role: z.enum(["ADMIN", "SUPERVISOR", "IES_OPERATOR", "STUDENT"]),
  scope: scopeInglesSchema,
  permissions: z.array(z.string()),
}).transform((u): Usuario => ({
  id: u.id,
  sesionId: u.sessionId,
  email: u.email,
  nombre: u.name,
  rol: ROL_DESDE_INGLES[u.role],
  alcance: u.scope,
  permisos: permisosConocidos(u.permissions, (p) => PERMISO_DESDE_INGLES[p]),
}));

export const usuarioSchema = usuarioBackendSchema.superRefine((u, ctx) => {
  // Coherencia rol ↔ alcance (regla 12 del diseño funcional).
  const esperado = u.rol === "OPERADOR" ? "IES" : u.rol === "ESTUDIANTE" ? "ESTUDIANTE" : "GLOBAL";
  if (u.alcance.tipo !== esperado) {
    ctx.addIssue({ code: "custom", message: `El rol ${u.rol} no admite el alcance ${u.alcance.tipo}.`, path: ["alcance"] });
  }
});

/** Respuesta de `POST /api/v1/auth/refresh` (JWT de 10 minutos). */
export const tokenSchema = z.object({ token: z.string().min(1) });

/** Códigos de error del backend que el frontend trata de forma especial. */
export const CODIGOS_ERROR = {
  cuentaMalConfigurada: "misconfigured_account",
  cuentaInactiva: "ACCOUNT_INACTIVE",
  csrfInvalido: "INVALID_CSRF_TOKEN",
} as const;

/** Cuerpo de error de Nest / Better Auth (`code` o `errorCode`; `message` puede ser un arreglo). */
export const errorApiSchema = z.object({
  code: z.string().optional(),
  errorCode: z.string().optional(),
  message: z.union([z.string(), z.array(z.string())]).optional(),
}).transform((e) => ({
  code: e.code ?? e.errorCode,
  message: Array.isArray(e.message) ? e.message.join(" ") : e.message,
}));

// ── Formularios ──────────────────────────────────────────────────────────────

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Ingresa un correo válido."));

/** Política del backend (HU-24): 8+ caracteres, mayúscula, minúscula, número y símbolo. */
export const passwordSchema = z.string()
  .min(8, "Mínimo 8 caracteres.")
  .regex(/[A-Z]/, "Debe incluir una mayúscula.")
  .regex(/[a-z]/, "Debe incluir una minúscula.")
  .regex(/\d/, "Debe incluir un número.")
  .regex(/[^A-Za-z0-9\s]/, "Debe incluir un símbolo.");

export const loginFormSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Ingresa tu contraseña."),
  rememberMe: z.boolean(),
});

export const forgotPasswordFormSchema = z.object({ email: emailSchema });

export const resetPasswordFormSchema = z.object({
  token: z.string().min(1, "El enlace de recuperación no es válido."),
  newPassword: passwordSchema,
  confirmation: z.string(),
}).refine((v) => v.newPassword === v.confirmation, { message: "Las contraseñas no coinciden.", path: ["confirmation"] });
