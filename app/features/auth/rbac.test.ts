import { describe, expect, it } from "vitest";
import { meAdmin, meAdminIngles, meEstudiante, meOperador, meSupervisorIngles } from "./__fixtures__/me";
import {
  cumple, iesDelUsuario, iniciales, NAVEGACION, NAVEGACION_ADMIN, navegacionPermitida,
  puedeNavegar, puedeVerIes, tienePermiso,
} from "./rbac";
import { usuarioSchema } from "./schemas";

const admin = usuarioSchema.parse(meAdmin);
const operador = usuarioSchema.parse(meOperador);
const estudiante = usuarioSchema.parse(meEstudiante);
const adminHu21 = usuarioSchema.parse(meAdminIngles);
const supervisor = usuarioSchema.parse(meSupervisorIngles);

const labels = (usuario: typeof admin, items = NAVEGACION) => navegacionPermitida(usuario, items).map((i) => i.label);

describe("permisos", () => {
  it("se leen de /auth/me, no del rol", () => {
    expect(tienePermiso(admin, "bitacora:ver")).toBe(true);
    expect(tienePermiso({ ...admin, permisos: [] }, "bitacora:ver")).toBe(false);
  });
  it("sin sesión no hay permisos", () => {
    expect(tienePermiso(null, "reportes:ver")).toBe(false);
    expect(cumple(null, [])).toBe(false);
  });
  it("basta con uno de los permisos del requisito", () => {
    expect(cumple(operador, ["ies:configurar", "modelo:configurar"])).toBe(true);
    expect(cumple(estudiante, ["ies:configurar", "modelo:configurar"])).toBe(false);
  });
});

describe("matriz de acceso a rutas (sección 11)", () => {
  it.each([
    ["/app", true, true, true],
    ["/estudiantes", true, true, false],
    ["/instituciones", true, true, false],
    ["/instituciones/ies-1/modelo", true, true, false],
    ["/beneficiarios", true, true, false],
    ["/beneficiarios/cargar-excel", true, true, false],
    ["/periods", true, true, false],
    ["/usuarios", false, false, false],
    ["/ruta-sin-regla", false, false, false],
  ])("%s → admin %s, operador %s, estudiante %s", (ruta, a, o, e) => {
    expect(puedeNavegar(admin, ruta)).toBe(a);
    expect(puedeNavegar(operador, ruta)).toBe(o);
    expect(puedeNavegar(estudiante, ruta)).toBe(e);
  });

  it("/usuarios solo con usuarios:gestionar (Admin de HU-21)", () => {
    expect(puedeNavegar(adminHu21, "/usuarios")).toBe(true);
    expect(puedeNavegar(adminHu21, "/usuarios/123")).toBe(true);
    expect(puedeNavegar(supervisor, "/usuarios")).toBe(false);
  });

  it("no confunde prefijos parecidos", () => {
    expect(puedeNavegar(operador, "/usuarios-x")).toBe(false);
  });

  it("sin sesión no navega", () => {
    expect(puedeNavegar(null, "/app")).toBe(false);
  });
});

describe("menú según permisos", () => {
  it("administrador", () => {
    expect(labels(admin)).toEqual(["Inicio", "Entrevistas", "Admisiones", "Estudiantes", "Beneficiarios", "Seguimiento", "Plan de condonación", "Reportes"]);
    expect(labels(admin, NAVEGACION_ADMIN)).toEqual(["Instituciones", "Periodos", "Bitácora", "Configuración"]);
    expect(labels(adminHu21, NAVEGACION_ADMIN)).toContain("Usuarios");
  });
  it("operador: sin bitácora ni configuración global", () => {
    expect(labels(operador, NAVEGACION_ADMIN)).toEqual(["Instituciones", "Periodos"]);
  });
  it("estudiante: solo su información", () => {
    expect(labels(estudiante)).toEqual(["Inicio", "Plan de condonación", "Reportes"]);
    expect(labels(estudiante, NAVEGACION_ADMIN)).toEqual([]);
  });
  it("supervisor: aprueba planes y consulta reportes", () => {
    expect(labels(supervisor)).toEqual(["Inicio", "Plan de condonación", "Reportes"]);
  });
});

describe("alcance (regla 12)", () => {
  it("el admin ve cualquier IES; el operador y el estudiante solo la suya", () => {
    expect(puedeVerIes(admin, "otra")).toBe(true);
    expect(puedeVerIes(operador, "ies-demo-001")).toBe(true);
    expect(puedeVerIes(operador, "otra")).toBe(false);
    expect(puedeVerIes(estudiante, "otra")).toBe(false);
    expect(puedeVerIes(null, "ies-demo-001")).toBe(false);
  });
  it("devuelve la IES del usuario", () => {
    expect(iesDelUsuario(admin)).toBeNull();
    expect(iesDelUsuario(operador)).toBe("ies-demo-001");
  });
});

describe("iniciales", () => {
  it("toma hasta dos palabras", () => {
    expect(iniciales("Daniela Pérez Gómez")).toBe("DP");
    expect(iniciales("  ")).toBe("?");
  });
});
