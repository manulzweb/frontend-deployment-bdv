import { describe, expect, it } from "vitest";
import { meAdmin, meEstudiante, meOperador, meSupervisor } from "./__fixtures__/me";
import { iesDelUsuario, iniciales, NAVEGACION, NAVEGACION_ADMIN, puedeEditarCatalogo, puedeNavegar, puedeVerIes } from "./rbac";
import { usuarioSchema } from "./schemas";

const admin = usuarioSchema.parse(meAdmin);
const operador = usuarioSchema.parse(meOperador);
const estudiante = usuarioSchema.parse(meEstudiante);

describe("menú sin permisos", () => {
  it("muestra todas las secciones, cada una con una ruta del panel o deshabilitada", () => {
    const rutas = [...NAVEGACION, ...NAVEGACION_ADMIN].flatMap((item) => (item.to ? [item.to] : []));
    expect(rutas).toEqual(["/", "/estudiantes", "/beneficiarios", "/plan-condonacion", "/reportes", "/cierres", "/instituciones", "/modelos", "/periods", "/usuarios", "/bitacora"]);
  });
});

describe("destino de retorno después del login", () => {
  it.each([
    "/", "/usuarios", "/periods", "/estudiantes", "/beneficiarios",
    "/bitacora", "/instituciones", "/instituciones/ies-1/programas",
    "/instituciones/ies-1/modelo", "/beneficiarios/cargar-excel",
  ])("evalúa %s según los permisos de la sesión", (ruta) => {
    for (const usuario of [admin, operador, estudiante]) {
      const restricted = (ruta === "/usuarios" || ruta === "/bitacora") && usuario !== admin;
      const restrictedStudentView = ruta !== "/" && usuario === estudiante;
      expect(puedeNavegar(usuario, ruta)).toBe(!restricted && !restrictedStudentView);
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

it("bloquea enlaces directos a programas y modelos de otra IES para el operador", () => {
  for (const vista of ["programas", "modelo"]) {
    expect(puedeNavegar(operador, "/instituciones/otra/" + vista)).toBe(false);
    expect(puedeNavegar(operador, "/instituciones/ies-1/" + vista)).toBe(true);
  }
});

it("permite al supervisor consultar sin importar ni gestionar", () => {
  const supervisor = usuarioSchema.parse(meSupervisor);
  expect(puedeNavegar(supervisor, "/estudiantes")).toBe(true);
  expect(puedeNavegar(supervisor, "/beneficiarios")).toBe(true);
  expect(puedeNavegar(supervisor, "/beneficiarios/cargar-excel")).toBe(false);
  expect(supervisor.permisos).not.toContain("estudiantes:gestionar");
});

it("abre los planes de condonación a quien tenga algún permiso de plan", () => {
  const supervisor = usuarioSchema.parse(meSupervisor);
  for (const usuario of [admin, supervisor, operador, estudiante]) expect(puedeNavegar(usuario, "/plan-condonacion")).toBe(true);
  const sinPlanes = { ...operador, permisos: operador.permisos.filter((permiso) => !permiso.startsWith("plan:")) };
  expect(puedeNavegar(sinPlanes, "/plan-condonacion")).toBe(false);
});

it("abre el cierre de fichas solo al operador y al administrador", () => {
  const supervisor = usuarioSchema.parse(meSupervisor);
  for (const usuario of [admin, operador]) expect(puedeNavegar(usuario, "/cierres")).toBe(true);
  for (const usuario of [supervisor, estudiante]) expect(puedeNavegar(usuario, "/cierres")).toBe(false);
});

it("limita reportes al permiso exportar", () => {
  expect(puedeNavegar(admin, "/reportes")).toBe(true);
  expect(puedeNavegar(estudiante, "/reportes")).toBe(false);
});

it("reserva la edición global de modelos al administrador", () => {
  expect(operador.permisos).toContain("modelo:configurar");
  expect(puedeEditarCatalogo(operador)).toBe(false);
  expect(puedeEditarCatalogo(admin)).toBe(true);
  expect(admin.permisos).toContain("autorreporte:configurar");
});

describe("protección de rutas por perfil", () => {
  it.each(["/modelos", "/modelos/v1", "/instituciones/ies-1/modelo", "/periods", "/configuracion", "/ESTUDIANTES/"])(
    "impide al estudiante acceder a %s incluso dentro de su IES", (path) => {
      expect(puedeNavegar(estudiante, path)).toBe(false);
      expect(puedeNavegar(admin, path)).toBe(true);
    },
  );
  it("exige permiso de consulta o gestión para los dos directorios", () => {
    for (const path of ["/estudiantes", "/beneficiarios"]) {
      expect(puedeNavegar({ ...operador, permisos: [] }, path)).toBe(false);
      expect(puedeNavegar({ ...operador, permisos: ["estudiantes:gestionar"] }, path)).toBe(true);
    }
  });
});
