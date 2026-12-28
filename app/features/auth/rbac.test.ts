import { describe, expect, it } from "vitest";
import { meAdmin, meEstudiante, meOperador, meSupervisor } from "./__fixtures__/me";
import {
  esSupervisor, iesDelUsuario, iniciales, NAVEGACION, NAVEGACION_ADMIN, puedeEditarCatalogo, puedeEliminar,
  puedeNavegar, puedeVerIes, tienePermiso,
} from "./rbac";
import { usuarioSchema } from "./schemas";

const admin = usuarioSchema.parse(meAdmin);
const supervisor = usuarioSchema.parse(meSupervisor);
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
    ["/", [true, true, true, true]],
    ["/estudiantes", [true, true, true, false]],
    ["/beneficiarios", [true, true, true, false]],
    ["/beneficiarios/cargar-excel", [true, false, true, false]],
    ["/plan-condonacion", [true, true, true, true]],
    ["/reportes", [true, true, true, false]],
    ["/cierres", [true, true, true, false]],
    ["/instituciones", [true, true, true, false]],
    ["/instituciones/ies-1/programas", [true, true, true, false]],
    ["/instituciones/ies-1/modelo", [true, true, true, false]],
    ["/instituciones/otra/programas", [true, true, false, false]],
    ["/instituciones/otra/modelo", [true, true, false, false]],
    ["/modelos", [true, true, false, false]],
    ["/modelos/m1", [true, true, false, false]],
    ["/periods", [true, true, true, false]],
    ["/usuarios", [true, false, false, false]],
    ["/bitacora", [true, false, false, false]],
    ["/ayuda", [true, true, true, true]],
  ] as const)("evalúa %s para los 4 roles", (ruta, [okAdmin, okSup, okOp, okEst]) => {
    expect(puedeNavegar(admin, ruta)).toBe(okAdmin);
    expect(puedeNavegar(supervisor, ruta)).toBe(okSup);
    expect(puedeNavegar(operador, ruta)).toBe(okOp);
    expect(puedeNavegar(estudiante, ruta)).toBe(okEst);
    expect(puedeNavegar(null, ruta)).toBe(false);
  });

  it.each(["/login", "/app", "/periodos", "/usuarios-x", "//example.org", "https://example.org"])(
    "descarta %s como destino del panel", (ruta) => {
      expect(puedeNavegar(admin, ruta)).toBe(false);
    },
  );
});

describe("alcance (regla 12) y restricciones de Supervisor", () => {
  it("el admin y el supervisor ven alcance global; el operador solo su IES y el estudiante no accede a IES", () => {
    expect(puedeVerIes(admin, "otra")).toBe(true);
    expect(puedeVerIes(supervisor, "otra")).toBe(true);
    expect(puedeVerIes(operador, "ies-1")).toBe(true);
    expect(puedeVerIes(operador, "otra")).toBe(false);
    expect(puedeVerIes(estudiante, "ies-1")).toBe(false);
    expect(puedeVerIes(estudiante, "otra")).toBe(false);
    expect(puedeVerIes(null, "ies-1")).toBe(false);
  });
  it("devuelve la IES del usuario", () => {
    expect(iesDelUsuario(admin)).toBeNull();
    expect(iesDelUsuario(operador)).toBe("ies-1");
  });
  it("consulta permisos explícitos y prohíbe eliminar/anular al supervisor", () => {
    expect(tienePermiso(admin, "usuarios:gestionar")).toBe(true);
    expect(tienePermiso(supervisor, "plan:aprobar")).toBe(true);
    expect(tienePermiso(null, "exportar")).toBe(false);
    expect(esSupervisor(supervisor)).toBe(true);
    expect(esSupervisor(admin)).toBe(false);
    expect(puedeEliminar(admin)).toBe(true);
    expect(puedeEliminar(operador)).toBe(true);
    expect(puedeEliminar(supervisor)).toBe(false);
    expect(puedeEliminar(estudiante)).toBe(false);
    expect(puedeEliminar(null)).toBe(false);
  });
});

describe("iniciales", () => {
  it("toma hasta dos palabras", () => {
    expect(iniciales("Daniela Pérez Gómez")).toBe("DP");
    expect(iniciales("  ")).toBe("?");
  });
});

it("abre los planes de condonación a quien tenga algún permiso de plan", () => {
  for (const usuario of [admin, supervisor, operador, estudiante]) expect(puedeNavegar(usuario, "/plan-condonacion")).toBe(true);
  const sinPlanes = { ...operador, permisos: operador.permisos.filter((permiso) => !permiso.startsWith("plan:")) };
  expect(puedeNavegar(sinPlanes, "/plan-condonacion")).toBe(false);
});

it("reserva la edición global de modelos al administrador", () => {
  expect(operador.permisos).toContain("modelo:configurar");
  expect(puedeEditarCatalogo(operador)).toBe(false);
  expect(puedeEditarCatalogo(supervisor)).toBe(false);
  expect(puedeEditarCatalogo(admin)).toBe(true);
  expect(admin.permisos).toContain("autorreporte:configurar");
});
