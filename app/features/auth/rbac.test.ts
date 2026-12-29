import { tabItems } from "~/shell/navigation";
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
    expect(rutas).toEqual(["/", "/estudiantes", "/beneficiarios", "/autorreporte", "/autorreportes", "/plan-condonacion", "/alertas", "/reportes", "/promociones", "/cierres", "/instituciones", "/modelos", "/periodos", "/usuarios", "/bitacora"]);
  });
});

describe("destino de retorno después del login", () => {
  it.each([
    "/", "/usuarios", "/periodos", "/estudiantes", "/beneficiarios",
    "/bitacora", "/instituciones", "/instituciones/ies-1/programas",
    "/instituciones/ies-1/modelo", "/beneficiarios/cargar-excel",
  ])("evalúa %s según los permisos de la sesión", (ruta) => {
    for (const usuario of [admin, operador, estudiante]) {
      const restricted = (ruta === "/usuarios" || ruta === "/bitacora") && usuario !== admin;
      const restrictedStudentView = !["/", "/periodos"].includes(ruta) && usuario === estudiante;
      expect(puedeNavegar(usuario, ruta)).toBe(!restricted && !restrictedStudentView);
    }
    expect(puedeNavegar(null, ruta)).toBe(false);
  });

  it.each(["/login", "/app", "/periods", "/usuarios-x", "//example.org", "https://example.org"])(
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

describe("protección de rutas por perfil", () => {
  it.each(["/modelos", "/modelos/v1", "/instituciones/ies-1/modelo", "/configuracion", "/ESTUDIANTES/"])(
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
  it("abre al estudiante su seguimiento y el calendario de semestres", () => {
    expect(puedeNavegar(estudiante, "/periodos")).toBe(true);
    expect(puedeNavegar(estudiante, "/mi-seguimiento")).toBe(true);
    for (const usuario of [admin, supervisor, operador]) expect(puedeNavegar(usuario, "/mi-seguimiento")).toBe(false);
    expect(tabItems(estudiante).every((ruta) => puedeNavegar(estudiante, ruta))).toBe(true);
  });
  it("abre los autorreportes a la institución y la Secretaría, y su cuestionario solo al administrador", () => {
    for (const usuario of [admin, supervisor, operador]) expect(puedeNavegar(usuario, "/autorreportes")).toBe(true);
    expect(puedeNavegar(admin, "/configuracion/autorreportes")).toBe(true);
    for (const usuario of [supervisor, operador, estudiante]) expect(puedeNavegar(usuario, "/configuracion/autorreportes")).toBe(false);
    for (const usuario of [estudiante, null]) expect(puedeNavegar(usuario, "/autorreportes")).toBe(false);
    for (const permiso of ["reportes:ver", "exportar"]) {
      expect(puedeNavegar({ ...operador, permisos: operador.permisos.filter((item) => item !== permiso) }, "/autorreportes")).toBe(false);
    }
  });
  it("abre las sesiones a todos los roles", () => {
    for (const usuario of [admin, supervisor, operador, estudiante]) expect(puedeNavegar(usuario, "/sesiones")).toBe(true);
  });
  it("habilita autorreporte solo para estudiante y bloquea vistas de gestión", () => {
    expect(puedeNavegar(estudiante, "/autorreporte")).toBe(true);
    expect(puedeNavegar(admin, "/autorreporte")).toBe(false);
    expect(puedeNavegar(operador, "/autorreporte")).toBe(false);
    for (const ruta of ["/estudiantes", "/instituciones", "/instituciones/ies-1/programas", "/modelos", "/modelos/m1"]) {
      expect(puedeNavegar(estudiante, ruta)).toBe(false);
    }
  });

  it("habilita /autorreportes para staff con reportes:ver y /configuracion/autorreportes solo para ADMIN", () => {
    expect(puedeNavegar(admin, "/autorreportes")).toBe(true);
    expect(puedeNavegar(supervisor, "/autorreportes")).toBe(true);
    expect(puedeNavegar(operador, "/autorreportes")).toBe(true);
    expect(puedeNavegar(estudiante, "/autorreportes")).toBe(false);
    expect(
      puedeNavegar({ ...operador, permisos: operador.permisos.filter((p) => p !== "reportes:ver") }, "/autorreportes"),
    ).toBe(false);

    expect(puedeNavegar(admin, "/configuracion/autorreportes")).toBe(true);
    expect(puedeNavegar(supervisor, "/configuracion/autorreportes")).toBe(false);
    expect(puedeNavegar(operador, "/configuracion/autorreportes")).toBe(false);
    expect(puedeNavegar(estudiante, "/configuracion/autorreportes")).toBe(false);
    expect(
      puedeNavegar(
        { ...admin, permisos: admin.permisos.filter((p) => p !== "autorreporte:configurar") },
        "/configuracion/autorreportes",
      ),
    ).toBe(false);
  });

  it("habilita /alertas para staff con estudiantes:consultar y bloquea al estudiante", () => {
    expect(puedeNavegar(admin, "/alertas")).toBe(true);
    expect(puedeNavegar(supervisor, "/alertas")).toBe(true);
    expect(puedeNavegar(operador, "/alertas")).toBe(true);
    expect(puedeNavegar(estudiante, "/alertas")).toBe(false);
    expect(
      puedeNavegar({ ...operador, permisos: operador.permisos.filter((p) => p !== "estudiantes:consultar") }, "/alertas"),
    ).toBe(false);
  });

  it("habilita /promociones para staff autorizado y bloquea al estudiante", () => {
    expect(puedeNavegar(admin, "/promociones")).toBe(true);
    expect(puedeNavegar(supervisor, "/promociones")).toBe(true);
    expect(puedeNavegar(operador, "/promociones")).toBe(true);
    expect(puedeNavegar(estudiante, "/promociones")).toBe(false);
    expect(
      puedeNavegar(
        {
          ...operador,
          permisos: operador.permisos.filter(
            (p) => p !== "promocion:ejecutar" && p !== "promocion:aprobar-excepcion" && p !== "reportes:ver",
          ),
        },
        "/promociones",
      ),
    ).toBe(false);
  });
});
