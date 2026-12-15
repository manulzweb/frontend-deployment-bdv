import { describe, expect, it } from "@jest/globals";
import { meAdmin, meEstudiante, meOperador, meSupervisor } from "./__fixtures__/me";
import {
  cumple, iesDelUsuario, iniciales, NAVEGACION, NAVEGACION_ADMIN, navegacionPermitida,
  puedeNavegar, puedeVerIes, requisitoDeRuta, tienePermiso,
} from "./rbac";
import { usuarioSchema } from "./schemas";

const admin = usuarioSchema.parse(meAdmin);
const supervisor = usuarioSchema.parse(meSupervisor);
const operador = usuarioSchema.parse(meOperador);
const estudiante = usuarioSchema.parse(meEstudiante);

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
    ["/", true, true, true, true],
    ["/estudiantes", true, false, true, false],
    ["/beneficiarios", true, false, true, false],
    ["/beneficiarios/cargar-excel", true, false, true, false],
    ["/instituciones", true, false, true, false],
    ["/instituciones/ies-1/modelo", true, false, true, false],
    ["/periods", true, false, true, false],
    ["/usuarios", true, false, false, false],
    ["/usuarios/123", true, false, false, false],
    ["/ruta-sin-regla", false, false, false, false],
  ])("%s → admin %s, supervisor %s, operador %s, estudiante %s", (ruta, a, s, o, e) => {
    expect(puedeNavegar(admin, ruta)).toBe(a);
    expect(puedeNavegar(supervisor, ruta)).toBe(s);
    expect(puedeNavegar(operador, ruta)).toBe(o);
    expect(puedeNavegar(estudiante, ruta)).toBe(e);
  });

  it("el Inicio se compara exacto: no abre todo el panel", () => {
    expect(requisitoDeRuta("/")).toEqual([]);
    expect(requisitoDeRuta("/cualquier-cosa")).toBeNull();
  });

  it("no confunde prefijos parecidos", () => {
    expect(puedeNavegar(admin, "/usuarios-x")).toBe(false);
  });

  it("sin sesión no navega", () => {
    expect(puedeNavegar(null, "/")).toBe(false);
  });
});

describe("menú según permisos", () => {
  it("administrador", () => {
    expect(labels(admin)).toEqual(["Inicio", "Entrevistas", "Admisiones", "Estudiantes", "Beneficiarios", "Seguimiento", "Plan de condonación", "Reportes"]);
    expect(labels(admin, NAVEGACION_ADMIN)).toEqual(["Instituciones", "Periodos", "Usuarios", "Bitácora", "Configuración"]);
  });
  it("operador: su IES, sin usuarios, bitácora ni configuración global", () => {
    expect(labels(operador, NAVEGACION_ADMIN)).toEqual(["Instituciones", "Periodos"]);
  });
  it("supervisor: aprueba planes y consulta reportes", () => {
    expect(labels(supervisor)).toEqual(["Inicio", "Plan de condonación", "Reportes"]);
    expect(labels(supervisor, NAVEGACION_ADMIN)).toEqual([]);
  });
  it("estudiante: solo su información", () => {
    expect(labels(estudiante)).toEqual(["Inicio", "Plan de condonación", "Reportes"]);
    expect(labels(estudiante, NAVEGACION_ADMIN)).toEqual([]);
  });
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
