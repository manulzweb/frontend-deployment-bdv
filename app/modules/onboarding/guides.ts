import type { Rol } from "~/features/auth/schemas";

/** What the guide needs to know to mark a step as done. */
export interface Progress {
  institutions: number;
  programs: number;
  operators: number;
  publishedModels: boolean;
  periods: number;
  students: number;
  openPeriods: number;
  firstInstitutionId?: string;
}

export interface GuideStep {
  id: string;
  title: string;
  why: string;
  how: string[];
  actions: { label: string; to: string }[];
  done?: boolean;
}

const programsPath = (id?: string) => (id ? `/instituciones/${encodeURIComponent(id)}/programas` : "/instituciones");
const modelPath = (id?: string) => (id ? `/instituciones/${encodeURIComponent(id)}/modelo` : "/instituciones");

export function adminSteps(progress: Progress): GuideStep[] {
  return [
    {
      id: "institutions",
      title: "Revisa las universidades",
      why: "Las del programa ya vienen cargadas.",
      how: [
        "Abre Instituciones y entra a cada universidad.",
        "Comprueba el nombre y el NIT, y completa el contacto.",
        "Si falta una, pulsa «Nueva institución».",
      ],
      actions: [{ label: "Ver instituciones", to: "/instituciones" }],
      done: progress.institutions > 0,
    },
    {
      id: "programs",
      title: "Revisa sus programas",
      why: "Cada estudiante pertenece a un programa.",
      how: [
        "Dentro de la universidad, abre Programas.",
        "Confirma la duración en semestres y la jornada: se cargaron como diurnos.",
        "Para añadir otro, pulsa «Nuevo programa».",
      ],
      actions: [{ label: "Ver programas", to: programsPath(progress.firstInstitutionId) }],
      done: progress.programs > 0,
    },
    {
      id: "operators",
      title: "Crea los operadores",
      why: "Son las personas de cada universidad que registran estudiantes y notas.",
      how: [
        "Abre Usuarios y pulsa «Nuevo usuario».",
        "Escribe nombre y correo, elige el rol Operador de IES y su universidad.",
        "Le llegará un correo para crear su contraseña.",
      ],
      actions: [{ label: "Ir a Usuarios", to: "/usuarios" }],
      done: progress.operators > 0,
    },
    {
      id: "grading",
      title: "Publica el modelo de calificación",
      why: "Define los cortes y la nota mínima. Sin él, la universidad sigue en borrador.",
      how: [
        "Abre las plantillas y pulsa «Crear plantilla». Los pesos de los cortes deben sumar 100 %.",
        "Revisa la plantilla y pulsa «Publicar versión».",
        "En la universidad, abre Modelo y pulsa «Asignar modelo».",
      ],
      actions: [
        { label: "Crear la plantilla", to: "/modelos?nuevo=1" },
        { label: "Asignar a la universidad", to: modelPath(progress.firstInstitutionId) },
      ],
      done: progress.publishedModels,
    },
    {
      id: "period",
      title: "Crea el periodo académico",
      why: "Fija las fechas de los cortes, los autorreportes y el cierre.",
      how: [
        "Abre Periodos y pulsa «Nuevo periodo».",
        "Escribe el código (por ejemplo, 2027-1), las fechas y las ventanas de cada corte.",
        "Déjalo programado: se abre cuando estén los estudiantes.",
      ],
      actions: [{ label: "Ir a Periodos", to: "/periodos" }],
      done: progress.periods > 0,
    },
    {
      id: "students",
      title: "Registra los estudiantes",
      why: "Uno a uno o todos a la vez desde Excel.",
      how: [
        "Para pocos, usa «Registrar beneficiario».",
        "Para muchos, descarga la plantilla de Excel, llénala y súbela. Se valida antes de guardar.",
      ],
      actions: [
        { label: "Registrar uno", to: "/beneficiarios?registrar=1" },
        { label: "Cargar desde Excel", to: "/beneficiarios/cargar-excel" },
      ],
      done: progress.students > 0,
    },
    {
      id: "open",
      title: "Abre el periodo",
      why: "Se crea la ficha de seguimiento de cada estudiante activo.",
      how: ["Entra al periodo programado y pulsa «Abrir periodo».", "Desde ese momento los operadores pueden registrar notas."],
      actions: [{ label: "Ir a Periodos", to: "/periodos" }],
      done: progress.openPeriods > 0,
    },
  ];
}

export const SUPERVISOR_STEPS: GuideStep[] = [
  {
    id: "institutions",
    title: "Consulta las universidades",
    why: "Ves todas, con sus programas.",
    how: ["Abre Instituciones y entra a la universidad que quieras revisar."],
    actions: [{ label: "Ver instituciones", to: "/instituciones" }],
  },
  {
    id: "students",
    title: "Revisa a los estudiantes",
    why: "Consulta su estado, notas y riesgo.",
    how: ["Abre Estudiantes, busca por nombre o documento y entra a su ficha."],
    actions: [{ label: "Ver estudiantes", to: "/estudiantes" }],
  },
  {
    id: "plans",
    title: "Revisa los planes de condonación",
    why: "Los crea cada operador por estudiante; aquí ves su avance.",
    how: ["Abre Plan de condonación y filtra por estado.", "Entra a un plan para ver actividades y evidencias."],
    actions: [{ label: "Ver planes", to: "/plan-condonacion" }],
  },
  {
    id: "alerts",
    title: "Atiende las alertas",
    why: "Señalan a quién hay que acompañar primero.",
    how: ["Abre Alertas y revisa las de riesgo alto."],
    actions: [{ label: "Ver alertas", to: "/alertas" }],
  },
  {
    id: "reports",
    title: "Descarga reportes",
    why: "Excel con los datos del programa.",
    how: ["Abre Reportes, elige el tipo y los filtros, y descarga el archivo cuando esté listo."],
    actions: [{ label: "Ir a Reportes", to: "/reportes" }],
  },
];

/** Only the roles that run the programme get a guide. */
export const hasGuide = (role: Rol | undefined) => role === "ADMIN" || role === "SUPERVISOR";

export const guideKey = (userId: string) => `bdv:first-steps:${userId}`;
