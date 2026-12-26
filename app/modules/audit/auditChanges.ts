import { PLAN_STATUS_BADGES } from "~/modules/condonation-plans/constants/status";
import { catalogLabel } from "~/modules/grading/utils/catalog";
import type { RuleOperator } from "~/modules/grading/types/grading.types";
import {
  AVERAGE_TYPE_LABEL, describeRule, DIMENSION_LABEL, ENGLISH_MODE_LABEL, GRADE_TYPE_LABEL, MISSING_POLICY_LABEL,
  MODEL_TYPE_LABEL, OPERATOR_LABEL, PERIODICITY_LABEL, RISK_LEVEL_LABEL, SINGLE_MODE_LABEL, VERSION_STATUS_BADGE,
} from "~/modules/grading/utils/labels";
import { INSTITUTION_STATUS_BADGES } from "~/modules/institutions/constants/institutionStatus";
import { PROGRAM_SCHEDULE_LABELS } from "~/modules/programs/constants/programs";
import { STATUS_CAUSE_LABELS, STUDENT_STATUS_BADGES } from "~/modules/students/constants/status";
import { formatCalendarDate, formatDateTime } from "~/modules/students/utils/format";
import { ROLE_LABELS, USER_STATUS_BADGES } from "~/modules/users/constants/userLabels";
import { maskUuids } from "~/shared/api/httpClient";
import type { AuditEntry } from "./auditService";

type NameOfIes = (id?: string | null) => string;
type Fields = Record<string, unknown>;

/** `before` and `after` are `null` when there is no value. */
export interface AuditChange { key: string; label: string; before: string | null; after: string | null }

/** Technical fields, internal references without a readable name, and the reason (the detail shows it on its own). */
const HIDDEN_FIELDS = new Set([
  "id", "createdAt", "updatedAt", "reason", "gradingModelId", "modelId", "sourceVersionId", "publishedById", "registeredById",
  "closureRequestedById", "trackingRecordId", "componentId", "beneficiaryId", "formId", "questionIds", "position",
]);

const FIELD_LABELS: Record<string, string> = {
  value: "Valor",
  fullName: "Nombre completo",
  name: "Nombre",
  code: "Código",
  documentNumber: "Documento",
  taxId: "NIT",
  contactInfo: "Contacto",
  email: "Correo",
  phone: "Teléfono",
  sex: "Sexo",
  originSchool: "Colegio de procedencia",
  admissionDate: "Fecha de ingreso",
  currentSemester: "Semestre actual",
  cohortYear: "Convocatoria",
  effectiveDate: "Fecha efectiva",
  role: "Rol",
  status: "Estado",
  statusCause: "Causa",
  active: "Activo",
  iesId: "Institución",
  programId: "Programa",
  studentId: "Estudiante",
  periodId: "Periodo",
  schedule: "Jornada",
  durationSemesters: "Semestres",
  startDate: "Inicio",
  endDate: "Fin",
  gradeDeadline: "Plazo de notas",
  extendedDeadline: "Plazo ampliado",
  closed: "Cerrado",
  version: "Versión",
  model: "Modelo",
  modelType: "Tipo de modelo",
  versionId: "Versión de modelo",
  scaleMin: "Escala mínima",
  scaleMax: "Escala máxima",
  decimals: "Decimales",
  passingGrade: "Nota aprobatoria",
  riskThreshold: "Umbral de riesgo",
  periodicity: "Periodicidad",
  tracksAttendance: "Registra asistencia",
  minAttendancePct: "Asistencia mínima (%)",
  englishMode: "Inglés",
  englishPassingGrade: "Nota aprobatoria de inglés",
  tracksMerits: "Registra méritos",
  tracksFailedSubjects: "Registra asignaturas perdidas",
  maxFailedSubjects: "Máximo de asignaturas perdidas",
  cutoffConfig: "Cortes",
  gradeType: "Tipo de nota",
  projectProgress: "Proyecta el avance",
  missingCutoffPolicy: "Cortes sin nota",
  singleGradeConfig: "Nota única",
  gradeCount: "Cantidad de notas",
  mode: "Modo",
  averageType: "Tipo de promedio",
  components: "Componentes",
  weightPct: "Peso (%)",
  required: "Obligatorio",
  promotionRules: "Reglas de promoción",
  blocking: "Bloqueante",
  riskRules: "Reglas de riesgo",
  dimension: "Dimensión",
  indicator: "Indicador",
  operator: "Operador",
  level: "Nivel",
  weight: "Peso",
  publishedAt: "Fecha de publicación",
  fromPeriodId: "Desde el periodo",
  toPeriodId: "Hasta el periodo",
  registeredAt: "Fecha de registro",
  gradeCutoffWindows: "Fechas de cortes",
  selfReportWindows: "Fechas de autorreportes",
  cutoffOrder: "Corte",
  extensionReason: "Motivo de la ampliación",
  closedAt: "Fecha de cierre",
  closingReason: "Motivo del cierre",
  closureRequestedAt: "Cierre solicitado",
  closureRequestReason: "Motivo de la solicitud",
  semester: "Semestre",
  estimatedGrade: "Nota estimada",
  finalGrade: "Nota final",
  normalizedGrade: "Nota normalizada",
  academicStatus: "Estado académico",
  attendancePct: "Asistencia (%)",
  failedSubjects: "Asignaturas perdidas",
  merits: "Méritos",
  observations: "Observaciones",
  recommendations: "Recomendaciones",
  returnComment: "Comentario de devolución",
  grade: "Nota",
  cumulativeGrade: "Nota acumulada",
  progressPct: "Avance (%)",
  gradedOn: "Fecha de la nota",
  notGraded: "Sin calificar",
  notGradedReason: "Motivo sin calificar",
  notes: "Notas",
  correctionReason: "Motivo de la corrección",
  submittedAt: "Fecha de envío",
  applies: "Aplica",
  passed: "Aprobado",
  languageLevel: "Nivel de idioma",
  contactName: "Nombre",
  address: "Dirección",
  website: "Sitio web",
  windowName: "Ventana",
  answerCount: "Respuestas",
  format: "Formato",
  filters: "Filtros",
  rows: "Filas",
  event: "Evento",
  // Condonation plans: entries saved before `objectives` was renamed to `observations`.
  objectives: "Observaciones",
  modality: "Modalidad",
  activities: "Actividades",
  durationUnit: "Unidad de duración",
  durationValue: "Duración",
  intensityHours: "Intensidad (horas)",
};

const SEX_LABELS: Record<string, string> = { FEMALE: "Femenino", MALE: "Masculino", OTHER: "Otro", NOT_REPORTED: "No informado" };
const PERIOD_STATUS_LABELS: Record<string, string> = { SCHEDULED: "Programado", OPEN: "Abierto", CLOSED: "Cerrado" };

const labelsOf = (badges: Record<string, { label: string }>) =>
  Object.fromEntries(Object.entries(badges).map(([key, { label }]) => [key, label]));
const STATUS_LABELS: Record<string, Record<string, string>> = {
  beneficiary: labelsOf(STUDENT_STATUS_BADGES),
  student: labelsOf(STUDENT_STATUS_BADGES),
  user: labelsOf(USER_STATUS_BADGES),
  ies: labelsOf(INSTITUTION_STATUS_BADGES),
  academic_periods: PERIOD_STATUS_LABELS,
  grading_models: labelsOf(VERSION_STATUS_BADGE),
  grading_model_versions: labelsOf(VERSION_STATUS_BADGE),
  tracking_records: { OPEN: "Abierto", CLOSURE_REQUESTED: "Cierre solicitado", CORRECTION_PENDING: "Corrección pendiente", CLOSED: "Cerrado" },
  cutoff_grades: { DRAFT: "Borrador", SUBMITTED: "Enviada" },
  condonation_plan: labelsOf(PLAN_STATUS_BADGES),
  condonation_plans: labelsOf(PLAN_STATUS_BADGES),
  condonationplan: labelsOf(PLAN_STATUS_BADGES),
};
/** Backend values of every field but `status`, whose labels depend on the entity. */
const ENUM_LABELS: Record<string, Record<string, string>> = {
  statusCause: STATUS_CAUSE_LABELS,
  role: ROLE_LABELS,
  sex: SEX_LABELS,
  schedule: PROGRAM_SCHEDULE_LABELS,
  modelType: MODEL_TYPE_LABEL,
  periodicity: PERIODICITY_LABEL,
  englishMode: ENGLISH_MODE_LABEL,
  gradeType: GRADE_TYPE_LABEL,
  missingCutoffPolicy: MISSING_POLICY_LABEL,
  mode: SINGLE_MODE_LABEL,
  averageType: AVERAGE_TYPE_LABEL,
  dimension: DIMENSION_LABEL,
  level: RISK_LEVEL_LABEL,
  operator: OPERATOR_LABEL,
  academicStatus: { PASSED: "Aprobado", FAILED: "Reprobado", AT_RISK: "En riesgo" },
  event: { password_reset: "Restablecimiento de contraseña" },
  durationUnit: { HOURS: "Horas", DAYS: "Días", WEEKS: "Semanas", MONTHS: "Meses" },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const looksLikeId = (value: string) => UUID_RE.test(value) || /^(?=.*\d)[a-z0-9]{20,}$/i.test(value);

function isRecord(value: unknown): value is Fields {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Users are recorded as what the request sent (`body`) plus a summary of the response (`result`). */
function fieldsOf(value: unknown): { fields: Fields; partial: boolean } {
  if (value === null || value === undefined) return { fields: {}, partial: false };
  if (!isRecord(value)) return { fields: { value }, partial: false };
  if (isRecord(value.body) || isRecord(value.result)) {
    return { fields: { ...(isRecord(value.result) ? value.result : {}), ...(isRecord(value.body) ? value.body : {}) }, partial: true };
  }
  return { fields: { ...value }, partial: false };
}

function fieldLabel(key: string, value?: unknown): string {
  // `version` is a number, or a nested record with its own fields.
  if (key === "version" && value !== undefined && !isRecord(value)) return "Número de versión";
  return FIELD_LABELS[key]
    ?? maskUuids(key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/^\p{L}/u, (c) => c.toUpperCase()));
}

/** `null`, empty text, empty lists and empty objects all mean that there is no value. */
function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  return typeof value === "object" && Object.keys(value).length === 0;
}

interface Context { entity: string; nameOf: NameOfIes }

/** One line per item, e.g. "Corte 1 · Peso (%): 30 · Obligatorio: Sí". */
function formatItem(item: unknown, context: Context): string {
  if (!isRecord(item)) return formatField("value", item, context);
  const { name, indicator, operator, value, ...rest } = item;
  const parts: string[] = [];
  if (typeof name === "string") parts.push(formatField("name", name, context));
  if (typeof indicator === "string" && typeof operator === "string" && operator in OPERATOR_LABEL) {
    parts.push(describeRule(indicator, operator as RuleOperator, Number(value)));
  } else Object.assign(rest, { indicator, operator, value });
  for (const [key, content] of Object.entries(rest)) {
    if (!HIDDEN_FIELDS.has(key) && !isEmpty(content)) parts.push(`${fieldLabel(key, content)}: ${formatField(key, content, context)}`);
  }
  return parts.join(" · ");
}

function formatField(key: string, value: unknown, context: Context): string {
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return value.toLocaleString("es-CO", { useGrouping: false, maximumFractionDigits: 4 });
  if (Array.isArray(value)) return value.map((item) => formatItem(item, context)).join("\n");
  if (isRecord(value)) return formatItem(value, context);
  if (typeof value !== "string") return "Sin valor";
  if (key === "iesId") return context.nameOf(value);
  if (looksLikeId(value)) return "Identificador registrado";
  const label = (key === "status" ? STATUS_LABELS[context.entity] : ENUM_LABELS[key])?.[value];
  if (label) return label;
  if (key === "name" || key === "code") return maskUuids(catalogLabel(value));
  // A calendar day may be stored as midnight UTC: converting it to Bogotá time would show the day before.
  const day = /^(\d{4}-\d{2}-\d{2})(T00:00:00(\.000)?Z)?$/.exec(value);
  if (day) return formatCalendarDate(day[1]);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return formatDateTime(value);
  return maskUuids(value);
}

function compare(before: Fields, after: Fields, keys: string[], path: string[], labels: string[], context: Context): AuditChange[] {
  return keys.flatMap((key): AuditChange[] => {
    const [old, current] = [before[key], after[key]];
    if (HIDDEN_FIELDS.has(key) || (isEmpty(old) && isEmpty(current)) || JSON.stringify(old) === JSON.stringify(current)) return [];
    const keyPath = [...path, key];
    const label = [...labels, fieldLabel(key, isEmpty(current) ? old : current)];
    // A nested record is shown field by field instead of as raw data.
    if (isRecord(old) || isRecord(current)) {
      const [a, b] = [isRecord(old) ? old : {}, isRecord(current) ? current : {}];
      return compare(a, b, [...new Set([...Object.keys(a), ...Object.keys(b)])], keyPath, label, context);
    }
    return [{
      key: keyPath.join("."),
      label: label.join(" · "),
      before: isEmpty(old) ? null : formatField(key, old, context),
      after: isEmpty(current) ? null : formatField(key, current, context),
    }];
  });
}

/** Fields that differ between the old and the new value of the entry, ready to show. */
export function auditChanges(entry: AuditEntry, nameOf: NameOfIes): AuditChange[] {
  const { fields: before } = fieldsOf(entry.oldValue);
  const { fields: after, partial } = fieldsOf(entry.newValue);
  if (["beneficiary", "student"].includes(entry.entity.toLowerCase())) {
    for (const fields of [before, after]) {
      if ("cause" in fields) {
        fields.statusCause = fields.cause;
        delete fields.cause;
      }
    }
  }
  // A partial record only says what was sent: a field missing from it did not change.
  const keys = partial ? Object.keys(after) : [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return compare(before, after, keys, [], [], { entity: entry.entity.toLowerCase(), nameOf });
}
