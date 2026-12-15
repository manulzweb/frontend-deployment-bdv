import { describe, expect, it } from "vitest";
import { meAdmin, meAdminIngles, meEstudiante, meOperador, meSupervisorIngles } from "./__fixtures__/me";
import {
  errorApiSchema, forgotPasswordFormSchema, loginFormSchema, passwordSchema,
  resetPasswordFormSchema, tokenSchema, usuarioSchema,
} from "./schemas";

describe("usuarioSchema (contrato /auth/me)", () => {
  it.each([["ADMIN", meAdmin], ["OPERADOR", meOperador], ["ESTUDIANTE", meEstudiante]])("acepta la respuesta real de HU-24 para %s", (rol, body) => {
    const usuario = usuarioSchema.parse(body);
    expect(usuario.rol).toBe(rol);
    expect(usuario.permisos).toEqual(body.permisos);
  });

  it("normaliza la forma en inglés de HU-21 al modelo interno", () => {
    const usuario = usuarioSchema.parse(meAdminIngles);
    expect(usuario).toMatchObject({ sesionId: "s-admin", nombre: "Admin Prueba", rol: "ADMIN", alcance: { tipo: "GLOBAL" } });
    expect(usuario.permisos).toEqual(["ies:configurar", "estudiantes:gestionar", "bitacora:ver", "usuarios:gestionar"]);
  });

  it("mapea IES_OPERATOR y STUDENT con su alcance", () => {
    const op = usuarioSchema.parse({ ...meAdminIngles, role: "IES_OPERATOR", scope: { type: "IES", iesId: "i1" }, permissions: [] });
    expect(op).toMatchObject({ rol: "OPERADOR", alcance: { tipo: "IES", iesId: "i1" } });
    const est = usuarioSchema.parse({ ...meAdminIngles, role: "STUDENT", scope: { type: "STUDENT", studentId: "e1", iesId: null }, permissions: [] });
    expect(est).toMatchObject({ rol: "ESTUDIANTE", alcance: { tipo: "ESTUDIANTE", estudianteId: "e1", iesId: null } });
  });

  it("reconoce el rol SUPERVISOR", () => {
    expect(usuarioSchema.parse(meSupervisorIngles)).toMatchObject({ rol: "SUPERVISOR", permisos: ["plan:aprobar", "reportes:ver", "exportar"] });
  });

  it("descarta permisos desconocidos en vez de concederlos", () => {
    const usuario = usuarioSchema.parse({ ...meOperador, permisos: ["reportes:ver", "superpoder:todo"] });
    expect(usuario.permisos).toEqual(["reportes:ver"]);
  });

  it("acepta estudiantes sin IES (el backend lo permite)", () => {
    const body = { ...meEstudiante, alcance: { tipo: "ESTUDIANTE", estudianteId: "e1", iesId: null } };
    expect(usuarioSchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ["rol desconocido", { ...meAdmin, rol: "ROOT" }],
    ["sin permisos", { ...meAdmin, permisos: undefined }],
    ["operador sin IES", { ...meOperador, alcance: { tipo: "GLOBAL" } }],
    ["admin con alcance IES", { ...meAdmin, alcance: { tipo: "IES", iesId: "x" } }],
    ["IES vacía", { ...meOperador, alcance: { tipo: "IES", iesId: "" } }],
    ["cuerpo nulo", null],
  ])("rechaza %s", (_caso, body) => {
    expect(usuarioSchema.safeParse(body).success).toBe(false);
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
});

describe("política de contraseña (HU-24)", () => {
  it.each(["Abcdef1!", "Segura#2026", "Nueva-1a2bZ9!"])("acepta %s", (value) => {
    expect(passwordSchema.safeParse(value).success).toBe(true);
  });
  it.each([["corta", "Ab1!"], ["sin mayúscula", "abcdef1!"], ["sin minúscula", "ABCDEF1!"], ["sin número", "Abcdefg!"], ["sin símbolo", "Abcdefg1"]])("rechaza %s", (_caso, value) => {
    expect(passwordSchema.safeParse(value).success).toBe(false);
  });
});

describe("formularios", () => {
  it("login normaliza el correo", () => {
    expect(loginFormSchema.parse({ email: "  Admin@BDV.test ", password: "x", rememberMe: true }).email).toBe("admin@bdv.test");
    expect(loginFormSchema.safeParse({ email: "no-es-correo", password: "x", rememberMe: false }).success).toBe(false);
    expect(loginFormSchema.safeParse({ email: "a@b.co", password: "", rememberMe: false }).success).toBe(false);
  });
  it("recuperación exige un correo válido", () => {
    expect(forgotPasswordFormSchema.safeParse({ email: "x" }).success).toBe(false);
    expect(forgotPasswordFormSchema.parse({ email: "Op@BDV.test" }).email).toBe("op@bdv.test");
  });
  it("cambio de contraseña exige token, política y confirmación", () => {
    expect(resetPasswordFormSchema.safeParse({ token: "t", newPassword: "Abcdef1!", confirmation: "Abcdef1!" }).success).toBe(true);
    const distinta = resetPasswordFormSchema.safeParse({ token: "t", newPassword: "Abcdef1!", confirmation: "Abcdef1?" });
    expect(distinta.success).toBe(false);
    expect(distinta.error?.issues[0]?.path).toEqual(["confirmation"]);
    expect(resetPasswordFormSchema.safeParse({ token: "", newPassword: "Abcdef1!", confirmation: "Abcdef1!" }).success).toBe(false);
  });
});
