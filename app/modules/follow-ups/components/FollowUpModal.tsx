import { useEffect, useMemo, useState } from "react";
import { Field, Form, Formik, useFormikContext, type FormikErrors, type FormikHelpers } from "formik";
import { periodService } from "~/modules/periods/services/periodService";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { programService } from "~/modules/programs/services/programService";
import { RISK_LABELS } from "~/modules/students/constants/risk";
import { getInitials } from "~/modules/students/utils/format";
import type { Student } from "~/modules/students/types/student.types";
import { Modal } from "~/shared/components/Modal";
import {
  EMPTY_FOLLOW_UP,
  FINAL_MOMENT,
  FOLLOW_UP_TABS,
  LIFE_PROJECT_INDICATORS,
  OBSERVATION_MAX,
  WELLBEING_INDICATORS,
} from "../constants/followUp";
import { buildFollowUpSchema } from "../schemas/followUpSchema";
import { followUpService } from "../services/followUpService";
import type { FollowUpFormValues, FollowUpPayload, FollowUpTab, GradingModelContext } from "../types/followUp.types";
import {
  academicRisk,
  dimensionLevel,
  evaluatedCount,
  formatGrade,
  momentLabel,
  parseDecimal,
  semesterProgress,
  todayInBogota,
} from "../utils/followUpPreview";
import {
  CutoffPicker,
  DimensionFooter,
  FieldError,
  IndicatorSection,
  SummaryCard,
  cardClassName,
  indicatorList,
  inputClassName,
  labelClassName,
  useFieldA11y,
} from "./FollowUpSections";

interface FollowUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  institutionName: string;
}

interface FollowUpContext {
  periods: AcademicPeriod[];
  programName: string | null;
  model: GradingModelContext | null;
}

type LoadState = { status: "loading" } | { status: "error"; message: string } | ({ status: "ready" } & FollowUpContext);

const secondaryButton =
  "rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-bold text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton =
  "rounded-lg bg-brand-blue px-6 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

/** Same height on every tab (and while loading), so the dialog does not jump when switching. */
const BODY_HEIGHT = "h-[min(46rem,calc(100dvh-9rem))]";

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/** The period in progress, otherwise the most recent one. */
function defaultPeriod(periods: AcademicPeriod[]): AcademicPeriod | undefined {
  return periods.find((period) => period.status === "OPEN") ?? periods[0];
}

/** Cutoff whose grade window of the period contains today, if any. */
function currentCutoff(period: AcademicPeriod | undefined): number | null {
  const today = todayInBogota();
  const window = period?.gradeCutoffWindows.find(
    (item) => item.cutoffOrder !== undefined && item.startDate.slice(0, 10) <= today && today <= item.endDate.slice(0, 10),
  );
  return window?.cutoffOrder ?? null;
}

function failedSubjectsOf(values: FollowUpFormValues): number | null {
  return /^\d+$/.test(values.failedSubjects.trim()) ? Number(values.failedSubjects) : null;
}

function academicRiskOf(model: GradingModelContext | null, values: FollowUpFormValues) {
  if (!model) return "none" as const;
  return academicRisk(model, {
    grade: parseDecimal(values.grade),
    attendance: parseDecimal(values.attendance),
    failedSubjects: failedSubjectsOf(values),
  });
}

function toPayload(values: FollowUpFormValues, student: Student, model: GradingModelContext): FollowUpPayload {
  const indicators = (group: FollowUpFormValues["wellbeing"] | FollowUpFormValues["lifeProject"]) =>
    Object.fromEntries(
      Object.entries(group).map(([key, item]) => [
        key,
        { level: item.rating === "" ? "none" : item.rating, observation: item.observation.trim() || null },
      ]),
    );
  return {
    beneficiaryId: student.id,
    periodId: values.periodId,
    gradingModelVersionId: model.versionId,
    cutoffPosition: values.cutoffPosition === FINAL_MOMENT ? null : Number(values.cutoffPosition),
    grade: parseDecimal(values.grade) ?? 0,
    attendancePct: parseDecimal(values.attendance),
    failedSubjects: failedSubjectsOf(values),
    cutoffDate: values.cutoffDate,
    academicObservation: values.academicObservation.trim() || null,
    wellbeing: indicators(values.wellbeing),
    lifeProject: indicators(values.lifeProject),
    recommendations: values.recommendations.trim() || null,
  };
}

const INDICATOR_TITLES: Record<string, string> = Object.fromEntries(
  [...WELLBEING_INDICATORS, ...LIFE_PROJECT_INDICATORS].map((item) => [item.key, item.title]),
);

/** Flattens Formik errors into readable lines for the summary. */
function issuesOf(errors: FormikErrors<FollowUpFormValues>): string[] {
  const issues: string[] = [];
  for (const [key, value] of Object.entries(errors)) {
    if (typeof value === "string") issues.push(value);
    else if (value && typeof value === "object") {
      for (const [indicator, fields] of Object.entries(value as Record<string, Record<string, string>>)) {
        for (const message of Object.values(fields ?? {})) issues.push(`${INDICATOR_TITLES[indicator] ?? key}: ${message}`);
      }
    }
  }
  return issues;
}

/** Tab that holds the first error, to jump there when sending fails validation. */
function tabOfFirstError(errors: FormikErrors<FollowUpFormValues>): FollowUpTab {
  if (errors.wellbeing) return "wellbeing";
  if (errors.lifeProject || errors.recommendations) return "lifeProject";
  return "academic";
}

/** F4: individual follow-up of a student (academic, wellbeing and life project). */
export function FollowUpModal({ isOpen, onClose, student, institutionName }: FollowUpModalProps) {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [tab, setTab] = useState<FollowUpTab>("academic");

  useEffect(() => {
    if (!isOpen || !student) return;
    let cancelled = false;
    setLoad({ status: "loading" });
    Promise.all([
      periodService.getAll(),
      programService.getById(student.programId).then((program) => program.name, () => null),
      followUpService.getGradingModel(student.iesId, student.programId),
    ]).then(
      ([periods, programName, model]) => {
        if (cancelled) return;
        const sorted = [...periods].sort((a, b) => b.startDate.localeCompare(a.startDate));
        setLoad({ status: "ready", periods: sorted, programName, model });
      },
      (error: unknown) => {
        if (!cancelled) setLoad({ status: "error", message: errorText(error, "No se pudo cargar la información del seguimiento.") });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [isOpen, student]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Nuevo seguimiento individual"
      description="Beca de tu Vida · Registro del avance y acompañamiento"
      tone="brand"
      size="4xl"
      blurBackdrop
      bodyClassName="bg-canvas rounded-b-panel"
    >
      {!student || load.status === "loading" ? (
        <div className={`${BODY_HEIGHT} grid place-items-center px-6`}>
          <p role="status" className="text-sm text-muted">Cargando información del seguimiento…</p>
        </div>
      ) : load.status === "error" ? (
        <div className={`${BODY_HEIGHT} p-6`}>
        <p role="alert" className="rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-risk-high">
          {load.message}
        </p>
        </div>
      ) : (
        <FollowUpForm
          student={student}
          institutionName={institutionName}
          context={load}
          tab={tab}
          onTabChange={setTab}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

interface FollowUpFormProps {
  student: Student;
  institutionName: string;
  context: FollowUpContext;
  tab: FollowUpTab;
  onTabChange: (tab: FollowUpTab) => void;
  onClose: () => void;
}

function FollowUpForm({ student, institutionName, context, tab, onTabChange, onClose }: FollowUpFormProps) {
  const { periods, programName, model } = context;
  const schema = useMemo(() => buildFollowUpSchema(model), [model]);
  const [draftMessage, setDraftMessage] = useState<string | null>(null);

  const initialValues = useMemo<FollowUpFormValues>(() => {
    const period = defaultPeriod(periods);
    const position = currentCutoff(period) ?? model?.components[0]?.position;
    return { ...EMPTY_FOLLOW_UP, periodId: period?.id ?? "", cutoffPosition: position !== undefined ? String(position) : "" };
  }, [periods, model]);

  const handleSubmit = async (values: FollowUpFormValues, { setStatus }: FormikHelpers<FollowUpFormValues>) => {
    setStatus(null);
    setDraftMessage(null);
    if (!model) return;
    try {
      await followUpService.create(toPayload(values, student, model));
      onClose();
    } catch (error) {
      setStatus(errorText(error, "No se pudo registrar el seguimiento. Intenta nuevamente."));
    }
  };

  return (
    <Formik initialValues={initialValues} validationSchema={schema} onSubmit={handleSubmit}>
      {(formik) => {
        const { values, errors, isSubmitting, status, setStatus, validateForm, setTouched } = formik;
        const period = periods.find((item) => item.id === values.periodId);
        const moment = model ? momentLabel(model, values.cutoffPosition) : null;
        const isFinal = values.cutoffPosition === FINAL_MOMENT;
        const academic = academicRiskOf(model, values);
        const wellbeingItems = indicatorList(values.wellbeing);
        const lifeProjectItems = indicatorList(values.lifeProject);
        const tabIndex = FOLLOW_UP_TABS.findIndex((item) => item.id === tab);
        const issues = [
          ...(model ? [] : ["La IES no tiene un modelo de calificación asignado; no se puede registrar la parte académica."]),
          ...issuesOf(errors),
        ];

        const goTo = async (next: FollowUpTab) => {
          onTabChange(next);
          // The summary lists what is still missing, so validate everything on arrival.
          if (next === "summary") await validateForm();
        };

        const sendOrShowErrors = async () => {
          const found = await validateForm();
          if (Object.keys(found).length > 0) {
            // Mark every field as touched so the errors show next to them.
            await setTouched(
              JSON.parse(JSON.stringify(values, (_key, value) => (typeof value === "string" ? true : value))),
              false,
            );
            onTabChange(tabOfFirstError(found));
            return;
          }
          await formik.submitForm();
        };

        const saveDraft = async () => {
          setStatus(null);
          setDraftMessage(null);
          try {
            await followUpService.saveDraft(model ? toPayload(values, student, model) : { beneficiaryId: student.id });
            setDraftMessage("Borrador guardado.");
          } catch (error) {
            setStatus(errorText(error, "No se pudo guardar el borrador."));
          }
        };

        return (
          <Form noValidate className={`${BODY_HEIGHT} flex flex-col`}>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4 sm:px-6">
              <StudentCard
                student={student}
                institutionName={institutionName}
                programName={programName}
                model={model}
                periods={periods}
              />

              {model ? (
                <CutoffPicker
                  model={model}
                  currentPosition={currentCutoff(period)}
                  progress={semesterProgress(model, values.cutoffPosition)}
                />
              ) : (
                <p role="alert" className="rounded-xl border border-risk-mod/40 bg-risk-mod/10 px-4 py-3 text-sm text-ink">
                  La institución no tiene un modelo de calificación vigente. Configúralo en Instituciones → Modelo antes de registrar notas.
                </p>
              )}

              <div role="tablist" aria-label="Secciones del seguimiento" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {FOLLOW_UP_TABS.map((item) => (
                  <button
                    key={item.id}
                    id={`follow-up-tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    aria-controls="follow-up-panel"
                    onClick={() => goTo(item.id)}
                    className={`rounded-lg border px-3 py-2 text-sm motion-safe:transition-colors ${
                      tab === item.id ? "border-brand-blue bg-brand-blue font-bold text-white" : "border-line bg-surface text-ink hover:bg-canvas"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div id="follow-up-panel" role="tabpanel" aria-labelledby={`follow-up-tab-${tab}`} className="flex flex-col gap-3">
                {tab === "academic" && (
                  <AcademicSection model={model} momentName={moment} isFinal={isFinal} risk={academic} />
                )}
                {tab === "wellbeing" && (
                  <IndicatorSection title="Bienestar" group="wellbeing" indicators={WELLBEING_INDICATORS} />
                )}
                {tab === "lifeProject" && (
                  <>
                    <IndicatorSection title="Proyecto de vida" group="lifeProject" indicators={LIFE_PROJECT_INDICATORS} />
                    <DimensionFooter level={dimensionLevel(lifeProjectItems)} />
                  </>
                )}
                {tab === "summary" && (
                  <>
                    <section className={cardClassName} aria-labelledby="follow-up-summary-title">
                      <h3 id="follow-up-summary-title" className="text-lg text-ink">Resumen antes de enviar</h3>
                      <p className="mb-3 text-[11px] text-muted">Verifica los datos registrados y lo que aún necesita completarse.</p>
                      <div className="grid gap-3 md:grid-cols-3">
                        <SummaryCard
                          label="Académico"
                          value={
                            model && parseDecimal(values.grade) !== null
                              ? `${formatGrade(parseDecimal(values.grade)!, model.decimals)} / ${formatGrade(model.scaleMax, model.decimals)}`
                              : "Sin nota"
                          }
                          level={academic}
                        />
                        <SummaryCard
                          label="Bienestar"
                          value={`${evaluatedCount(wellbeingItems)} de ${wellbeingItems.length} indicadores`}
                          level={dimensionLevel(wellbeingItems)}
                        />
                        <SummaryCard
                          label="Proyecto de vida"
                          value={`${evaluatedCount(lifeProjectItems)} de ${lifeProjectItems.length} indicadores`}
                          level={dimensionLevel(lifeProjectItems)}
                        />
                      </div>
                    </section>

                    <section className={cardClassName} aria-labelledby="follow-up-checklist-title">
                      <h3 id="follow-up-checklist-title" className="font-sans text-sm font-bold text-ink">Antes de enviar</h3>
                      <ul className="mt-1.5 flex flex-col gap-1 text-[13px]">
                        {issues.map((issue) => (
                          <li key={issue} className="text-risk-high">• {issue}</li>
                        ))}
                        {issues.length === 0 && <li className="text-secondary">• Todo listo para enviar.</li>}
                        <li className="text-ink">• Confirma los indicadores no evaluados y adjunta soporte si la IES lo exige.</li>
                      </ul>
                    </section>

                    <p className="rounded-xl border border-secondary/30 bg-secondary-soft px-4 py-3 text-[13px] text-ink">
                      Al enviar, el corte quedará bloqueado. Podrás solicitar una corrección con motivo.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-b-panel border-t border-line bg-surface px-5 py-4 sm:px-6">
              {(status || draftMessage) && (
                <p
                  role={status ? "alert" : "status"}
                  className={`rounded-[10px] px-3 py-2 text-[13px] ${status ? "border border-risk-high/30 bg-risk-high/10 text-risk-high" : "bg-secondary-soft text-ink"}`}
                >
                  {status ?? draftMessage}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={saveDraft} disabled={isSubmitting} className={secondaryButton}>
                    Guardar borrador
                  </button>
                  <span className="hidden text-[11px] text-muted sm:inline">Puedes continuar después desde el borrador.</span>
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={onClose} disabled={isSubmitting} className={secondaryButton}>
                    Cancelar
                  </button>
                  {tab === "summary" ? (
                    <button type="button" onClick={sendOrShowErrors} disabled={isSubmitting || !model} className={primaryButton}>
                      {isSubmitting ? "Enviando…" : "Enviar seguimiento"}
                    </button>
                  ) : (
                    <button type="button" onClick={() => goTo(FOLLOW_UP_TABS[tabIndex + 1].id)} className={primaryButton}>
                      Continuar
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Form>
        );
      }}
    </Formik>
  );
}

interface StudentCardProps {
  student: Student;
  institutionName: string;
  programName: string | null;
  model: GradingModelContext | null;
  periods: AcademicPeriod[];
}

function StudentCard({ student, institutionName, programName, model, periods }: StudentCardProps) {
  const a11y = useFieldA11y();
  const facts = [
    { label: "Semestre", value: `${student.currentSemester}.º` },
    ...(model
      ? [
          { label: "Escala", value: `${formatGrade(model.scaleMin, model.decimals)} – ${formatGrade(model.scaleMax, model.decimals)}` },
          { label: "Modelo", value: model.modelLabel },
        ]
      : []),
  ];
  return (
    <section className={`${cardClassName} flex flex-wrap items-center justify-between gap-4`} aria-label="Datos del estudiante">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 flex-none place-items-center rounded-full bg-brand-green text-xs font-bold text-white">
          {getInitials(student.fullName)}
        </span>
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-ink">{student.fullName}</p>
          <p className="truncate text-[11px] text-muted">
            {institutionName}
            {programName ? ` · ${programName}` : ""}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-5">
        {facts.map((fact) => (
          <div key={fact.label}>
            <p className="text-[10px] text-muted">{fact.label}</p>
            <p className="text-[13px] text-ink">{fact.value}</p>
          </div>
        ))}
        <div className="w-[130px]">
          <label htmlFor="follow-up-period" className="mb-1 block text-[10px] text-muted">Periodo</label>
          <Field as="select" name="periodId" className={`${inputClassName} py-2`} {...a11y("periodId", "follow-up-period")}>
            {periods.length === 0 && <option value="">Sin periodos</option>}
            {periods.map((period) => (
              <option key={period.id} value={period.id}>{period.code}</option>
            ))}
          </Field>
          <FieldError name="periodId" id="follow-up-period" />
        </div>
      </div>
    </section>
  );
}

interface AcademicSectionProps {
  model: GradingModelContext | null;
  momentName: string | null;
  isFinal: boolean;
  risk: ReturnType<typeof academicRisk>;
}

function AcademicSection({ model, momentName, isFinal, risk }: AcademicSectionProps) {
  const a11y = useFieldA11y();
  const scale = model ? `${formatGrade(model.scaleMin, model.decimals)} – ${formatGrade(model.scaleMax, model.decimals)}` : "";
  const disabled = !model;
  const { values } = useFormikContext<FollowUpFormValues>();
  const grade = parseDecimal(values.grade);

  return (
    <section className={cardClassName} aria-labelledby="follow-up-academic-title">
      <h3 id="follow-up-academic-title" className="text-lg text-ink">
        Académico{momentName ? ` · ${momentName}` : ""}
      </h3>
      <p className="mb-3 text-[11px] text-muted">Registra solo los datos fuente. El sistema calcula la nota final del periodo.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="follow-up-grade" className={labelClassName}>{isFinal ? "Nota final *" : "Nota del corte *"}</label>
          <Field name="grade" inputMode="decimal" placeholder={scale} disabled={disabled} className={inputClassName} {...a11y("grade", "follow-up-grade")} />
          <FieldError name="grade" id="follow-up-grade" />
        </div>
        <div>
          <label htmlFor="follow-up-attendance" className={labelClassName}>
            Asistencia (%){model?.tracksAttendance ? " *" : ""}
          </label>
          <Field name="attendance" inputMode="decimal" placeholder="0 – 100" disabled={disabled} className={inputClassName} {...a11y("attendance", "follow-up-attendance")} />
          <FieldError name="attendance" id="follow-up-attendance" />
        </div>
        <div>
          <label htmlFor="follow-up-failed" className={labelClassName}>Asignaturas perdidas</label>
          <Field name="failedSubjects" inputMode="numeric" placeholder="0" disabled={disabled} className={inputClassName} {...a11y("failedSubjects", "follow-up-failed")} />
          <FieldError name="failedSubjects" id="follow-up-failed" />
        </div>
        <div>
          <label htmlFor="follow-up-date" className={labelClassName}>{isFinal ? "Fecha de cierre *" : "Fecha del corte *"}</label>
          <Field name="cutoffDate" type="date" max={todayInBogota()} disabled={disabled} className={inputClassName} {...a11y("cutoffDate", "follow-up-date")} />
          <FieldError name="cutoffDate" id="follow-up-date" />
        </div>
      </div>
      <div className="mt-3">
        <label htmlFor="follow-up-academic-observation" className={labelClassName}>
          Observación académica{risk === "high" ? " *" : ""}
        </label>
        <Field
          as="textarea"
          rows={2}
          name="academicObservation"
          maxLength={OBSERVATION_MAX}
          placeholder="Obligatoria si el riesgo académico es Alto..."
          disabled={disabled}
          className={`${inputClassName} resize-y`}
          {...a11y("academicObservation", "follow-up-academic-observation")}
        />
        <FieldError name="academicObservation" id="follow-up-academic-observation" />
      </div>
      {model && (
        <p className="mt-3 text-[13px] text-ink" aria-live="polite">
          Nota registrada: <strong>{grade !== null ? `${formatGrade(grade, model.decimals)} / ${formatGrade(model.scaleMax, model.decimals)}` : "—"}</strong>
          {" · "}Riesgo académico estimado: {RISK_LABELS[risk]}
        </p>
      )}
    </section>
  );
}
