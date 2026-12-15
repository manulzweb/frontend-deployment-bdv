import { describe, expect, it } from "@jest/globals";
import { meAdmin, meEstudiante, meOperador, meSupervisor } from "./__fixtures__/me";
import {
  CODIGOS_ERROR, errorApiSchema, forgotPasswordFormSchema, loginFormSchema, passwordSchema,
  resetPasswordFormSchema, tokenSchema, usuarioSchema,
} from "./schemas";

describe("usuarioSchema (contrato GET /api/v1/auth/me)", () => {
  it("normaliza la respuesta real del admin al modelo interno", () => {
    const usuario = usuarioSchema.parse(meAdmin);
    expect(usuario).toMatchObject({ sesionId: "s-admin", nombre: "Test Admin", rol: "ADMIN", alcance: { tipo: "GLOBAL" } });
    expect(usuario.permisos).toHaveLength(meAdmin.permissions.length);
    expect(usuario.permisos).toContain("usuarios:gestionar");
    expect(usuario.permisos).toContain("bitacora:ver");
  });

  it.each([
    ["SUPERVISOR", meSupervisor, { tipo: "GLOBAL" }],
    ["OPERADOR", meOperador, { tipo: "IES", iesId: "ies-1" }],
    ["ESTUDIANTE", meEstudiante, { tipo: "ESTUDIANTE", estudianteId: "est-1", iesId: "ies-1" }],
  ])("mapea %s con su alcance", (rol, body, alcance) => {
    expect(usuarioSchema.parse(body)).toMatchObject({ rol, alcance });
  });

  it("descarta permisos desconocidos en vez de concederlos", () => {
    const usuario = usuarioSchema.parse({ ...meOperador, permissions: ["reports:view", "superpower:all"] });
    expect(usuario.permisos).toEqual(["reportes:ver"]);
  });

  it("acepta estudiantes sin IES (el backend lo permite)", () => {
    const body = { ...meEstudiante, scope: { type: "STUDENT", studentId: "e1", iesId: null } };
    expect(usuarioSchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ["rol desconocido", { ...meAdmin, role: "ROOT" }],
    ["sin permisos", { ...meAdmin, permissions: undefined }],
    ["operador con alcance global", { ...meOperador, scope: { type: "GLOBAL" } }],
    ["admin con alcance de IES", { ...meAdmin, scope: { type: "IES", iesId: "x" } }],
    ["IES vacía", { ...meOperador, scope: { type: "IES", iesId: "" } }],
    ["estudiante sin studentId", { ...meEstudiante, scope: { type: "STUDENT", iesId: null } }],
    ["sin sessionId", { ...meAdmin, sessionId: undefined }],
    ["cuerpo nulo", null],
  ])("rechaza %s", (_caso, body) => {
    expect(usuarioSchema.safeParse(body).success).toBe(false);
  });

  it("explica la incoherencia entre rol y alcance", () => {
    const result = usuarioSchema.safeParse({ ...meOperador, scope: { type: "GLOBAL" } });
    expect(result.error?.issues[0]).toMatchObject({ path: ["alcance"], message: "El rol OPERADOR no admite el alcance GLOBAL." });
  });
});

describe("tokenSchema", () => {
  it("exige un token no vacío", () => {
    expect(tokenSchema.safeParse({ token: "a.b.c" }).success).toBe(true);
    expect(tokenSchema.safeParse({ token: "" }).success).toBe(false);
    expect(tokenSchema.safeParse({}).success).toBe(false);
  });
});

describe("errorApiSchema", () => {
  it("une los mensajes de class-validator", () => {
    const body = { message: ["La contraseña debe tener al menos 8 caracteres", "Debe incluir una mayúscula"], error: "Bad Request", statusCode: 400 };
    expect(errorApiSchema.parse(body).message).toBe("La contraseña debe tener al menos 8 caracteres Debe incluir una mayúscula");
  });
  it("lee code o errorCode", () => {
    expect(errorApiSchema.parse({ code: "INVALID_EMAIL_OR_PASSWORD" }).code).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect(errorApiSchema.parse({ errorCode: "missing_credentials" }).code).toBe("missing_credentials");
  });
  it.each([
    ["cuenta mal configurada", { message: "The IES operator has no IES assigned", code: CODIGOS_ERROR.cuentaMalConfigurada }],
    ["cuenta inactiva", { message: "The account is inactive.", code: CODIGOS_ERROR.cuentaInactiva }],
    ["CSRF inválido", { message: "Invalid or missing CSRF token", code: CODIGOS_ERROR.csrfInvalido }],
  ])("reconoce el código de %s del backend", (_caso, body) => {
    expect(errorApiSchema.parse(body)).toEqual(body);
  });
  it("tolera cuerpos sin código ni mensaje", () => {
    expect(errorApiSchema.parse({})).toEqual({ code: undefined, message: undefined });
    expect(errorApiSchema.safeParse({ message: 42 }).success).toBe(false);
  });
});

describe("política de contraseña (HU-24, igual a la del backend)", () => {
  it.each(["Abcdef1!", "Segura#2026", "Nueva-1a2bZ9!"])("acepta %s", (value) => {
    expect(passwordSchema.safeParse(value).success).toBe(true);
  });
  it.each([
    ["corta", "Ab1!", "Mínimo 8 caracteres."],
    ["sin mayúscula", "abcdef1!", "Debe incluir una mayúscula."],
    ["sin minúscula", "ABCDEF1!", "Debe incluir una minúscula."],
    ["sin número", "Abcdefg!", "Debe incluir un número."],
    ["sin símbolo", "Abcdefg1", "Debe incluir un símbolo."],
  ])("rechaza una contraseña %s con un mensaje claro", (_caso, value, mensaje) => {
    const result = passwordSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain(mensaje);
  });
});

describe("formularios", () => {
  it("login normaliza el correo", () => {
    expect(loginFormSchema.parse({ email: "  Admin@Example.com ", password: "x", rememberMe: true }).email).toBe("admin@example.com");
    expect(loginFormSchema.safeParse({ email: "no-es-correo", password: "x", rememberMe: false }).error?.issues[0]?.message).toBe("Ingresa un correo válido.");
    expect(loginFormSchema.safeParse({ email: "no-es-correo", password: "x", rememberMe: false }).success).toBe(false);
    expect(loginFormSchema.safeParse({ email: "a@b.co", password: "", rememberMe: false }).error?.issues[0]?.message).toBe("Ingresa tu contraseña.");
  });
  it("recuperación exige un correo válido", () => {
    expect(forgotPasswordFormSchema.safeParse({ email: "x" }).success).toBe(false);
    expect(forgotPasswordFormSchema.parse({ email: "Op@Example.com" }).email).toBe("op@example.com");
  });
  it("cambio de contraseña exige token, política y confirmación", () => {
    expect(resetPasswordFormSchema.safeParse({ token: "t", newPassword: "Abcdef1!", confirmation: "Abcdef1!" }).success).toBe(true);
    const distinta = resetPasswordFormSchema.safeParse({ token: "t", newPassword: "Abcdef1!", confirmation: "Abcdef1?" });
    expect(distinta.success).toBe(false);
    expect(distinta.error?.issues[0]).toMatchObject({ path: ["confirmation"], message: "Las contraseñas no coinciden." });
    expect(resetPasswordFormSchema.safeParse({ token: "", newPassword: "Abcdef1!", confirmation: "Abcdef1!" }).success).toBe(false);
  });
});
