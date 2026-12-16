import { describe, expect, it } from "vitest";
import { meAdmin, meEstudiante, meOperador } from "./__fixtures__/me";
import { iesDelUsuario, iniciales, NAVEGACION, NAVEGACION_ADMIN, puedeNavegar, puedeVerIes } from "./rbac";
import { usuarioSchema } from "./schemas";

const admin = usuarioSchema.parse(meAdmin);
const operador = usuarioSchema.parse(meOperador);
const estudiante = usuarioSchema.parse(meEstudiante);

describe("menú sin permisos", () => {
  it("muestra todas las secciones y cada una abre una ruta del panel", () => {
    const rutas = [...NAVEGACION, ...NAVEGACION_ADMIN].map((item) => item.to);
    expect(rutas).toEqual([
      "/", "/admisiones", "/estudiantes", "/beneficiarios", "/seguimiento", "/plan-de-condonacion", "/reportes",
      "/instituciones", "/periods", "/usuarios", "/bitacora", "/configuracion",
    ]);
  });

  it("ya no incluye Entrevistas", () => {
    expect(NAVEGACION.map((item) => item.label)).not.toContain("Entrevistas");
  });
});

describe("destino de retorno después del login", () => {
  it.each([
    "/", "/usuarios", "/periods", "/estudiantes", "/beneficiarios",
    "/bitacora", "/instituciones", "/instituciones/ies-1/programas",
    "/instituciones/ies-1/modelo", "/beneficiarios/cargar-excel",
    "/admisiones", "/seguimiento", "/plan-de-condonacion", "/reportes", "/configuracion",
  ])("acepta %s con sesión independientemente del rol", (ruta) => {
    for (const usuario of [admin, operador, estudiante]) {
      expect(puedeNavegar(usuario, ruta)).toBe(true);
    }
    expect(puedeNavegar(null, ruta)).toBe(false);
  });

  it.each(["/login", "/app", "/periodos", "/usuarios-x", "//example.org", "https://example.org"])(
    "descarta %s como destino del panel", (ruta) => {
      expect(puedeNavegar(admin, ruta)).toBe(false);
    },
  );
});

describe("alcance (regla 12)", () => {
  it("el admin ve cualquier IES; el operador y el estudiante solo la suya", () => {
    expect(puedeVerIes(admin, "otra")).toBe(true);
    expect(puedeVerIes(operador, "ies-1")).toBe(true);
    expect(puedeVerIes(operador, "otra")).toBe(false);
    expect(puedeVerIes(estudiante, "otra")).toBe(false);
    expect(puedeVerIes(null, "ies-1")).toBe(false);
  });
  it("devuelve la IES del usuario", () => {
    expect(iesDelUsuario(admin)).toBeNull();
    expect(iesDelUsuario(operador)).toBe("ies-1");
  });
});

describe("iniciales", () => {
  it("toma hasta dos palabras", () => {
    expect(iniciales("Daniela Pérez Gómez")).toBe("DP");
    expect(iniciales("  ")).toBe("?");
  });
});
