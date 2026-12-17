import { describe, expect, it } from "vitest";
import {
  buildUpdatePayload, createUserFormSchema, fieldErrors, statusChangeSchema,
  updateUserFormSchema, userPageSchema, userQuerySchema, userSchema, type User,
} from "./userSchemas";

const user: User = {
  id: "u1", email: "op@bdv.test", name: "Operador", role: "IES_OPERATOR", status: "ACTIVE",
  iesId: "ies-1", studentId: null, createdAt: "2026-12-14T10:00:00.000Z", updatedAt: "2026-12-14T10:00:00.000Z",
};

describe("respuestas de /users", () => {
  it("valida un usuario y una página", () => {
    expect(userSchema.parse(user)).toEqual(user);
    const page = { data: [user], meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false } };
    expect(userPageSchema.parse(page).data).toHaveLength(1);
  });
  it("rechaza roles o estados desconocidos y fechas inválidas", () => {
    expect(userSchema.safeParse({ ...user, role: "ROOT" }).success).toBe(false);
    expect(userSchema.safeParse({ ...user, status: "BLOCKED" }).success).toBe(false);
    expect(userSchema.safeParse({ ...user, createdAt: "ayer" }).success).toBe(false);
  });
  it("la consulta aplica valores por defecto y límites", () => {
    expect(userQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(userQuerySchema.safeParse({ limit: 500 }).success).toBe(false);
    expect(userQuerySchema.parse({ staffOnly: "true" }).staffOnly).toBe("true");
  });
});

describe("crear usuario", () => {
  it("normaliza el correo y vincula la IES solo al operador", () => {
    expect(createUserFormSchema.parse({ email: " Ana@BDV.test ", name: " Ana ", role: "IES_OPERATOR", iesId: "ies-1" }))
      .toEqual({ email: "ana@bdv.test", name: "Ana", role: "IES_OPERATOR", iesId: "ies-1" });
    expect(createUserFormSchema.parse({ email: "s@bdv.test", name: "Sup", role: "SUPERVISOR", iesId: "" }).iesId).toBeNull();
  });
  it("el operador necesita IES y a la Secretaría nunca se le envía", () => {
    const sinIes = createUserFormSchema.safeParse({ email: "a@b.co", name: "A", role: "IES_OPERATOR", iesId: "" });
    expect(sinIes.success).toBe(false);
    expect(fieldErrors(sinIes.error!)).toHaveProperty("iesId");
    // Caso real: se escribió una IES y luego se cambió el rol; el campo queda oculto.
    expect(createUserFormSchema.parse({ email: "a@b.co", name: "A", role: "ADMIN", iesId: "ies-1" }).iesId).toBeNull();
  });
  it("no permite crear estudiantes desde aquí", () => {
    expect(createUserFormSchema.safeParse({ email: "a@b.co", name: "A", role: "STUDENT", iesId: "" }).success).toBe(false);
  });
  it("valida correo y nombre", () => {
    const result = createUserFormSchema.safeParse({ email: "x", name: "", role: "ADMIN", iesId: "" });
    expect(Object.keys(fieldErrors(result.error!))).toEqual(expect.arrayContaining(["email", "name"]));
  });
});

describe("editar usuario", () => {
  const form = (overrides: object) => updateUserFormSchema.parse({ name: user.name, role: user.role, iesId: "ies-1", reason: "Cambio de cargo", ...overrides });

  it("exige un motivo de al menos 5 caracteres", () => {
    expect(updateUserFormSchema.safeParse({ name: "A", role: "ADMIN", iesId: "", reason: "ok" }).success).toBe(false);
  });
  it("envía solo lo que cambió", () => {
    expect(buildUpdatePayload(user, form({ name: "Nuevo nombre" }))).toEqual({ name: "Nuevo nombre", reason: "Cambio de cargo" });
  });
  it("al pasar a Supervisor quita la IES", () => {
    expect(buildUpdatePayload(user, form({ role: "SUPERVISOR", iesId: "" }))).toEqual({ role: "SUPERVISOR", iesId: null, reason: "Cambio de cargo" });
  });
  it("sin cambios no hay nada que enviar", () => {
    expect(buildUpdatePayload(user, form({}))).toBeNull();
  });
});

describe("activar / desactivar", () => {
  it("exige motivo", () => {
    expect(statusChangeSchema.safeParse({ reason: "   " }).success).toBe(false);
    expect(statusChangeSchema.parse({ reason: "  Retiro del cargo " }).reason).toBe("Retiro del cargo");
  });
});

it("indica en español el límite de 254 caracteres del correo", () => {
  const parsed = createUserFormSchema.safeParse({ name: "Persona", role: "ADMIN", iesId: "", email: "a".repeat(250) + "@b.co" });
  expect(parsed.success).toBe(false);
  expect(fieldErrors(parsed.error!).email).toBe("Máximo 254 caracteres.");
});
