import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  ErrorMessage,
  Field,
  Form,
  Formik,
  type FormikErrors,
  type FormikProps,
  type FormikTouched,
} from "formik";
import {
  ArrowLeft,
  Calculator,
  CopyPlus,
  Lock,
  Save,
  Send,
} from "lucide-react";
import { institutionService } from "~/modules/institutions/services/institutionService";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { periodService } from "~/modules/periods/services/periodService";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { ApiError } from "~/shared/api/httpClient";
import {
  StatusBadge,
  type StatusBadgeMap,
} from "~/shared/components/StatusBadge";
import { CutsTableField } from "../components/CutsTableField";
import { GradeSimulatorModal } from "../components/GradeSimulatorModal";
import { gradingModelValidationSchema } from "../schemas/gradingModelSchema";
import { gradingModelService } from "../services/gradingModelService";
import type {
  GradingModel,
  GradingModelAssignment,
  GradingModelVersion,
  GradingModelVersionFormValues,
  VersionStatus,
} from "../types/gradingModel.types";
import { gradingErrorMessages } from "../utils/apiMessages";
import { positiveNumericInputProps } from "~/shared/utils/numericInput";
import {
  DEFAULT_FORM_VALUES,
  toCreatePayload,
  toFormValues,
  toVersionContent,
  usesWeights,
} from "../utils/versionMapper";

interface GradingModelPageProps {
  institutionId: string;
}

const VERSION_STATUS_BADGES: StatusBadgeMap<VersionStatus> = {
  DRAFT: { label: "Borrador", variant: "warning" },
  PUBLISHED: { label: "Publicado", variant: "success" },
  ARCHIVED: { label: "Archivado", variant: "neutral" },
};

const INPUT_CLASS =
  "w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none disabled:opacity-60";

/** Value of the version selector for a model that is not saved yet. */
const NEW_MODEL = "";

type Action = "DRAFT" | "ASSIGN";

function markAllTouched(
  values: GradingModelVersionFormValues,
): FormikTouched<GradingModelVersionFormValues> {
  return {
    code: true,
    name: true,
    modelType: true,
    gradeType: true,
    missingCutoffPolicy: true,
    singleGradeMode: true,
    averageType: true,
    scaleMin: true,
    scaleMax: true,
    decimals: true,
    passingGrade: true,
    riskThreshold: true,
    periodicity: true,
    minAttendancePct: true,
    englishMode: true,
    englishPassingGrade: true,
    maxFailedSubjects: true,
    fromPeriodId: true,
    components: values.components.map(() => ({
      name: true,
      weightPct: true,
      required: true,
    })),
  };
}

export function GradingModelPage({ institutionId }: GradingModelPageProps) {
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [models, setModels] = useState<GradingModel[]>([]);
  const [assignments, setAssignments] = useState<GradingModelAssignment[]>([]);
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState<string>(NEW_MODEL);
  const [loadedVersion, setLoadedVersion] = useState<GradingModelVersion | null>(null);
  const [draftInitialValues, setDraftInitialValues] =
    useState<GradingModelVersionFormValues>(DEFAULT_FORM_VALUES);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [submitAction, setSubmitAction] = useState<Action | null>(null);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);

  /** Opens a saved version, or a blank form for a new model. */
  const openVersion = useCallback(async (versionId: string) => {
    setSelectedVersionId(versionId);
    if (versionId === NEW_MODEL) {
      setLoadedVersion(null);
      setDraftInitialValues(DEFAULT_FORM_VALUES);
      return;
    }
    try {
      const version = await gradingModelService.getVersion(versionId);
      setLoadedVersion(version);
      setDraftInitialValues(toFormValues(version));
    } catch (error) {
      setLoadError(gradingErrorMessages(error, "No se pudo cargar la versión del modelo.").join(" "));
    }
  }, []);

  /** Loads the IES, the catalog, its assignments and the periods; then opens `versionId`. */
  const loadData = useCallback(
    async (versionId?: string) => {
      setLoadError(null);
      const [instResult, modelsResult, assignmentsResult, periodsResult] = await Promise.allSettled([
        institutionService.getById(institutionId),
        gradingModelService.listModels(),
        gradingModelService.listAssignments(institutionId),
        periodService.getAll(),
      ]);

      const errors: string[] = [];
      if (instResult.status === "fulfilled") setInstitution(instResult.value);
      else errors.push("No se pudo cargar la información de la institución.");

      if (modelsResult.status === "fulfilled") setModels(modelsResult.value);
      else errors.push(...gradingErrorMessages(modelsResult.reason, "No se pudieron cargar los modelos de calificación."));

      let current: GradingModelAssignment | undefined;
      if (assignmentsResult.status === "fulfilled") {
        setAssignments(assignmentsResult.value);
        current = assignmentsResult.value.find((item) => item.toPeriodId === null && item.programId === null);
      } else {
        errors.push("No se pudieron cargar los modelos asignados a la institución.");
      }

      if (periodsResult.status === "fulfilled") setPeriods(periodsResult.value);

      if (errors.length > 0) setLoadError(errors.join(" "));
      await openVersion(versionId ?? current?.versionId ?? NEW_MODEL);
      setIsLoading(false);
    },
    [institutionId, openVersion],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const periodName = useCallback(
    (id: string) => periods.find((period) => period.id === id)?.code ?? "un periodo",
    [periods],
  );

  /** The version in force for the whole IES (not for a single program). */
  const currentAssignment = useMemo(
    () => assignments.find((item) => item.toPeriodId === null && item.programId === null) ?? null,
    [assignments],
  );

  const versionOptions = useMemo(
    () =>
      models.flatMap((model) =>
        model.versions
          .filter((version) => version.status !== "ARCHIVED")
          .map((version) => ({
            id: version.id,
            label: `${model.code} · v${version.version} — ${VERSION_STATUS_BADGES[version.status].label}${
              version.id === currentAssignment?.versionId ? " (vigente)" : ""
            }`,
          })),
      ),
    [models, currentAssignment],
  );

  /** An assignment cannot start in a closed period (backend rule). */
  const assignablePeriods = useMemo(
    () => periods.filter((period) => period.status !== "CLOSED"),
    [periods],
  );

  const isNew = selectedVersionId === NEW_MODEL;
  const currentStatus: VersionStatus = loadedVersion?.status ?? "DRAFT";
  const isReadOnly = !isNew && currentStatus !== "DRAFT";
  const isCurrent = !isNew && selectedVersionId === currentAssignment?.versionId;

  const handleSelectVersion = (versionId: string) => {
    setFeedbackMessage(null);
    void openVersion(versionId);
  };

  /** The backend has no "new version" endpoint: a change becomes a new model. */
  const handleCloneAsDraft = () => {
    if (!loadedVersion) return;
    setFeedbackMessage(null);
    setSelectedVersionId(NEW_MODEL);
    setLoadedVersion(null);
    setDraftInitialValues({
      ...toFormValues(loadedVersion),
      code: "",
      name: `${loadedVersion.model.name} (copia)`,
      components: toFormValues(loadedVersion).components.map(({ id: _id, ...item }) => item),
    });
  };

  const validate = async (formik: FormikProps<GradingModelVersionFormValues>) => {
    const errors = (await formik.validateForm()) as FormikErrors<GradingModelVersionFormValues>;
    if (Object.keys(errors).length === 0) return true;
    formik.setTouched(markAllTouched(formik.values), false);
    formik.setErrors(errors);
    return false;
  };

  /** Creates the model (version 1) or replaces the content of the open DRAFT. Returns its id. */
  const saveDraft = async (values: GradingModelVersionFormValues): Promise<string> => {
    if (isNew) {
      const created = await gradingModelService.createModel(toCreatePayload(values));
      const draft = created.versions.find((version) => version.status === "DRAFT") ?? created.versions[0];
      return draft.id;
    }
    await gradingModelService.updateDraft(selectedVersionId, toVersionContent(values));
    return selectedVersionId;
  };

  const showError = (
    error: unknown,
    formik: FormikProps<GradingModelVersionFormValues>,
    fallback: string,
  ) => {
    if (error instanceof ApiError && error.status === 409 && /code/i.test(String(error.message))) {
      formik.setFieldError("code", gradingErrorMessages(error, fallback)[0]);
      return;
    }
    formik.setStatus(gradingErrorMessages(error, fallback));
  };

  const handleSaveDraft = async (formik: FormikProps<GradingModelVersionFormValues>) => {
    if (isReadOnly) return;
    setFeedbackMessage(null);
    formik.setStatus(null);
    if (!(await validate(formik))) return;

    setSubmitAction("DRAFT");
    try {
      const versionId = await saveDraft(formik.values);
      setFeedbackMessage("Borrador guardado. Puedes seguir editándolo o publicarlo y asignarlo a la institución.");
      await loadData(versionId);
    } catch (error) {
      showError(error, formik, "No se pudo guardar el borrador.");
    } finally {
      setSubmitAction(null);
    }
  };

  /** Saves and publishes the DRAFT if needed, then puts it in force for the IES. */
  const handlePublishAndAssign = async (formik: FormikProps<GradingModelVersionFormValues>) => {
    setFeedbackMessage(null);
    formik.setStatus(null);
    const { fromPeriodId } = formik.values;
    if (!fromPeriodId) {
      formik.setFieldTouched("fromPeriodId", true, false);
      formik.setFieldError("fromPeriodId", "Selecciona el periodo desde el cual rige el modelo");
      return;
    }
    if (!isReadOnly && !(await validate(formik))) return;

    setSubmitAction("ASSIGN");
    let versionId = selectedVersionId;
    try {
      if (!isReadOnly) {
        versionId = await saveDraft(formik.values);
        await gradingModelService.publish(versionId);
      }
      await gradingModelService.assign(institutionId, {
        versionId,
        fromPeriodId,
        programId: null,
        reason: null,
      });
      setFeedbackMessage(`Modelo asignado a la institución desde el periodo ${periodName(fromPeriodId)}.`);
      await loadData(versionId);
    } catch (error) {
      showError(error, formik, "No se pudo publicar o asignar el modelo.");
      // A step may have succeeded (saved or published): show the real state.
      if (versionId !== NEW_MODEL && versionId !== selectedVersionId) await loadData(versionId);
    } finally {
      setSubmitAction(null);
    }
  };

  if (isLoading) {
    return (
      <section className="mx-auto max-w-5xl space-y-4 p-6">
        <div className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
          Cargando configuración del modelo de calificación...
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="space-y-3">
        <Link
          to="/instituciones"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a instituciones
        </Link>

        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1>Modelo de calificación</h1>
              {isNew ? (
                <StatusBadge status="DRAFT" options={{ ...VERSION_STATUS_BADGES, DRAFT: { label: "Nuevo", variant: "neutral" } }} />
              ) : (
                <StatusBadge status={currentStatus} options={VERSION_STATUS_BADGES} />
              )}
            </div>
            <p className="mt-1 text-sm text-muted">
              {institution
                ? `${institution.name} · NIT ${institution.taxId}`
                : "Institución"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="version-selector"
              className="text-xs font-medium text-muted"
            >
              Modelo:
            </label>
            <select
              id="version-selector"
              value={selectedVersionId}
              onChange={(e) => handleSelectVersion(e.target.value)}
              className="max-w-xs rounded-control border border-line bg-surface px-3 py-1.5 text-sm text-ink focus:border-secondary focus:outline-none"
            >
              <option value={NEW_MODEL}>Nuevo modelo</option>
              {versionOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </header>
      </div>

      <div role="status" className="rounded-control border border-line bg-surface px-4 py-3 text-sm text-ink">
        {currentAssignment ? (
          <>
            Modelo vigente:{" "}
            <strong>
              {versionOptions.find((option) => option.id === currentAssignment.versionId)?.label.split(" — ")[0] ?? "modelo publicado"}
            </strong>{" "}
            desde el periodo <strong>{periodName(currentAssignment.fromPeriodId)}</strong>.
          </>
        ) : (
          <>
            Esta institución aún no tiene modelo de calificación. Al asignarle el primero, la institución queda{" "}
            <strong>activa</strong>.
          </>
        )}
      </div>

      {loadError && (
        <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-danger-ink">
          {loadError}
        </div>
      )}

      {feedbackMessage && (
        <div role="status" className="rounded-control border border-secondary/30 bg-secondary-soft px-4 py-3 text-sm text-success-ink">
          {feedbackMessage}
        </div>
      )}

      {isReadOnly && (
        <div className="flex flex-col justify-between gap-3 rounded-panel border border-line bg-primary-soft/40 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-sm text-ink">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <p>
              Esta versión está <strong>publicada y congelada</strong> (solo
              lectura). Puedes asignarla a la institución desde un periodo; para
              cambiarla, crea un modelo nuevo a partir de ella.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloneAsDraft}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-control bg-primary px-3.5 py-2 text-xs font-medium text-on-primary transition-opacity hover:opacity-90"
          >
            <CopyPlus className="h-4 w-4" />
            Crear modelo a partir de esta versión
          </button>
        </div>
      )}

      <Formik
        initialValues={draftInitialValues}
        validationSchema={gradingModelValidationSchema}
        onSubmit={() => {}}
        enableReinitialize
      >
        {(formik) => {
          const { values, status } = formik;
          const isSaving = submitAction !== null;

          return (
            <Form className="space-y-6">
              {Array.isArray(status) && status.length > 0 && (
                <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-danger-ink">
                  {status.length === 1 ? (
                    status[0]
                  ) : (
                    <ul className="list-disc space-y-0.5 pl-5">
                      {(status as string[]).map((message) => (
                        <li key={message}>{message}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Identificación del modelo */}
              <div className="rounded-panel border border-line bg-surface p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="code"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Código del modelo
                    </label>
                    <Field
                      id="code"
                      name="code"
                      type="text"
                      disabled={!isNew}
                      aria-describedby="identity-help"
                      placeholder="Ej. MOD-PREG-2027"
                      className={INPUT_CLASS}
                    />
                    <ErrorMessage
                      name="code"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="name"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Nombre descriptivo
                    </label>
                    <Field
                      id="name"
                      name="name"
                      type="text"
                      disabled={!isNew}
                      aria-describedby="identity-help"
                      placeholder="Ej. Modelo general por 3 cortes"
                      className={INPUT_CLASS}
                    />
                    <ErrorMessage
                      name="name"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>
                </div>
              </div>

              {!isNew && (
                <p id="identity-help" className="-mt-4 text-xs text-muted">
                  El código, el nombre y el tipo quedan fijos al crear el modelo.
                </p>
              )}

              {/* Paso 1 · Tipo de modelo */}
              <div className="space-y-4 rounded-panel border border-line bg-surface p-6">
                <div>
                  <h3 className="text-ink">Paso 1 · Tipo de modelo</h3>
                  <p className="text-xs text-muted">
                    Define si la IES reporta evaluaciones parciales por cortes o
                    una sola nota definitiva por periodo.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    {
                      value: "CUTOFFS",
                      title: "Por cortes (CUTOFFS)",
                      description:
                        "El periodo se divide en cortes parciales evaluados.",
                    },
                    {
                      value: "SINGLE_GRADE",
                      title: "Nota única (SINGLE_GRADE)",
                      description:
                        "La IES reporta únicamente la nota final del periodo.",
                    },
                  ].map((option) => (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer items-start gap-3 rounded-control border p-4 transition-colors ${
                        values.modelType === option.value
                          ? "border-secondary bg-secondary-soft/40"
                          : "border-line bg-canvas hover:bg-primary-soft/30"
                      } ${!isNew ? "cursor-not-allowed opacity-70" : ""}`}
                    >
                      <Field
                        type="radio"
                        name="modelType"
                        value={option.value}
                        disabled={!isNew}
                        className="mt-0.5 h-4 w-4 accent-secondary"
                      />
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {option.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {option.description}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
                <ErrorMessage
                  name="modelType"
                  component="p"
                  className="text-xs text-danger-ink"
                />
              </div>

              {/* Paso 2 · Cómo reporta la IES cada corte */}
              {values.modelType === "CUTOFFS" && (
                <div className="space-y-4 rounded-panel border border-line bg-surface p-6">
                  <div>
                    <h3 className="text-ink">
                      Paso 2 · ¿Cómo reporta la IES cada corte?
                    </h3>
                    <p className="text-xs text-muted">
                      Selecciona la modalidad de cálculo aplicable a los cortes
                      reportados.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                      {
                        value: "WEIGHTED",
                        title: "Ponderado (M1)",
                        description:
                          "Cada corte tiene un peso porcentual fijo (suma 100%).",
                      },
                      {
                        value: "CUMULATIVE",
                        title: "Acumulado (M2)",
                        description:
                          "Notas acumulativas con o sin pesos porcentuales.",
                      },
                      {
                        value: "PROGRESS",
                        title: "% de avance (M3)",
                        description:
                          "Porcentaje de cumplimiento (0–100%) proyectado a escala.",
                      },
                    ].map((option) => (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-start gap-3 rounded-control border p-4 transition-colors ${
                          values.gradeType === option.value
                            ? "border-secondary bg-secondary-soft/40"
                            : "border-line bg-canvas hover:bg-primary-soft/30"
                        } ${isReadOnly ? "cursor-not-allowed opacity-70" : ""}`}
                      >
                        <Field
                          type="radio"
                          name="gradeType"
                          value={option.value}
                          disabled={isReadOnly}
                          className="mt-0.5 h-4 w-4 accent-secondary"
                        />
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {option.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {option.description}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>

                  {values.gradeType === "PROGRESS" && (
                    <label className="inline-flex items-center gap-2 text-sm text-ink">
                      <Field
                        type="checkbox"
                        name="projectProgress"
                        disabled={isReadOnly}
                        className="h-4 w-4 accent-secondary"
                      />
                      Proyectar la nota final a partir del avance
                    </label>
                  )}
                </div>
              )}

              {/* Paso 2 · Cómo se obtiene la nota única */}
              {values.modelType === "SINGLE_GRADE" && (
                <div className="space-y-4 rounded-panel border border-line bg-surface p-6">
                  <div>
                    <h3 className="text-ink">Paso 2 · ¿Cómo se obtiene la nota?</h3>
                    <p className="text-xs text-muted">
                      La IES puede reportar la nota definitiva o varias notas que se promedian.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      { value: "DIRECT", title: "Nota directa", description: "La IES reporta una sola nota definitiva." },
                      { value: "AVERAGE", title: "Promedio de notas", description: "La IES reporta de 2 a 5 notas y se promedian." },
                    ].map((option) => (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-start gap-3 rounded-control border p-4 transition-colors ${
                          values.singleGradeMode === option.value
                            ? "border-secondary bg-secondary-soft/40"
                            : "border-line bg-canvas hover:bg-primary-soft/30"
                        } ${isReadOnly ? "cursor-not-allowed opacity-70" : ""}`}
                      >
                        <Field
                          type="radio"
                          name="singleGradeMode"
                          value={option.value}
                          disabled={isReadOnly}
                          className="mt-0.5 h-4 w-4 accent-secondary"
                        />
                        <div>
                          <p className="text-sm font-semibold text-ink">{option.title}</p>
                          <p className="mt-0.5 text-xs text-muted">{option.description}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                  {values.singleGradeMode === "AVERAGE" && (
                    <div className="sm:w-64">
                      <label htmlFor="averageType" className="mb-1.5 block text-sm font-medium text-ink">
                        Tipo de promedio
                      </label>
                      <Field as="select" id="averageType" name="averageType" disabled={isReadOnly} className={INPUT_CLASS}>
                        <option value="SIMPLE">Simple (todas pesan igual)</option>
                        <option value="WEIGHTED">Ponderado (cada nota con su peso)</option>
                      </Field>
                    </div>
                  )}
                </div>
              )}

              {/* Paso 3 · Escala y reglas */}
              <div className="space-y-5 rounded-panel border border-line bg-surface p-6">
                <div>
                  <h3 className="text-ink">Paso 3 · Escala y reglas</h3>
                  <p className="text-xs text-muted">
                    Configura la escala numérica, umbrales académicos y reglas
                    complementarias de seguimiento.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label
                      htmlFor="scaleMin"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Escala mínima
                    </label>
                    <Field
                      id="scaleMin"
                      name="scaleMin"
                      type="number"
                      min={0}
                      max={4.99}
                      step="0.01"
                      {...positiveNumericInputProps()}
                      disabled={isReadOnly}
                      className={INPUT_CLASS}
                    />
                    <ErrorMessage
                      name="scaleMin"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="scaleMax"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Escala máxima
                    </label>
                    <Field
                      id="scaleMax"
                      name="scaleMax"
                      type="number"
                      min={0.01}
                      max={5}
                      step="0.01"
                      {...positiveNumericInputProps()}
                      disabled={isReadOnly}
                      className={INPUT_CLASS}
                    />
                    <ErrorMessage
                      name="scaleMax"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="decimals"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Decimales
                    </label>
                    <Field
                      id="decimals"
                      name="decimals"
                      type="number"
                      min={0}
                      max={2}
                      step={1}
                      {...positiveNumericInputProps({ allowDecimal: false })}
                      disabled={isReadOnly}
                      className={INPUT_CLASS}
                    />
                    <ErrorMessage
                      name="decimals"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="passingGrade"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Nota mínima aprobatoria
                    </label>
                    <Field
                      id="passingGrade"
                      name="passingGrade"
                      type="number"
                      min={0.01}
                      max={5}
                      step="0.01"
                      {...positiveNumericInputProps()}
                      disabled={isReadOnly}
                      className={INPUT_CLASS}
                    />
                    <ErrorMessage
                      name="passingGrade"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="riskThreshold"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Umbral de riesgo
                    </label>
                    <Field
                      id="riskThreshold"
                      name="riskThreshold"
                      type="number"
                      min={0.01}
                      max={5}
                      step="0.01"
                      {...positiveNumericInputProps()}
                      disabled={isReadOnly}
                      className={INPUT_CLASS}
                    />
                    <ErrorMessage
                      name="riskThreshold"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="periodicity"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Periodicidad
                    </label>
                    <Field
                      as="select"
                      id="periodicity"
                      name="periodicity"
                      disabled={isReadOnly}
                      className={INPUT_CLASS}
                    >
                      <option value="SEMIANNUAL">Semestral</option>
                      <option value="FOUR_MONTH">Cuatrimestral</option>
                      <option value="QUARTERLY">Trimestral</option>
                      <option value="ANNUAL">Anual</option>
                    </Field>
                    <ErrorMessage
                      name="periodicity"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
                  {/* Asistencia */}
                  <div className="space-y-2 rounded-control border border-line bg-canvas p-3.5">
                    <label className="flex items-center gap-2 text-sm font-medium text-ink">
                      <Field
                        type="checkbox"
                        name="tracksAttendance"
                        disabled={isReadOnly}
                        className="h-4 w-4 accent-secondary"
                      />
                      Controlar asistencia mínima
                    </label>
                    {values.tracksAttendance && (
                      <div>
                        <label
                          htmlFor="minAttendancePct"
                          className="mb-1 block text-xs text-muted"
                        >
                          Asistencia mínima (%)
                        </label>
                        <Field
                          id="minAttendancePct"
                          name="minAttendancePct"
                          type="number"
                          min={1}
                          max={100}
                          step="0.1"
                          {...positiveNumericInputProps()}
                          disabled={isReadOnly}
                          placeholder="Ej. 80"
                          className={INPUT_CLASS}
                        />
                        <ErrorMessage
                          name="minAttendancePct"
                          component="p"
                          className="mt-1 text-xs text-danger-ink"
                        />
                      </div>
                    )}
                  </div>

                  {/* Materias perdidas */}
                  <div className="space-y-2 rounded-control border border-line bg-canvas p-3.5">
                    <label className="flex items-center gap-2 text-sm font-medium text-ink">
                      <Field
                        type="checkbox"
                        name="tracksFailedSubjects"
                        disabled={isReadOnly}
                        className="h-4 w-4 accent-secondary"
                      />
                      Controlar máximo de materias perdidas
                    </label>
                    {values.tracksFailedSubjects && (
                      <div>
                        <label
                          htmlFor="maxFailedSubjects"
                          className="mb-1 block text-xs text-muted"
                        >
                          Máx. materias perdidas permitidas
                        </label>
                        <Field
                          id="maxFailedSubjects"
                          name="maxFailedSubjects"
                          type="number"
                          min={0}
                          max={99}
                          step={1}
                          {...positiveNumericInputProps({ allowDecimal: false })}
                          disabled={isReadOnly}
                          placeholder="Ej. 1"
                          className={INPUT_CLASS}
                        />
                        <ErrorMessage
                          name="maxFailedSubjects"
                          component="p"
                          className="mt-1 text-xs text-danger-ink"
                        />
                      </div>
                    )}
                  </div>

                  {/* Inglés */}
                  <div className="space-y-2 rounded-control border border-line bg-canvas p-3.5">
                    <label
                      htmlFor="englishMode"
                      className="block text-sm font-medium text-ink"
                    >
                      Modo de Inglés
                    </label>
                    <Field
                      as="select"
                      id="englishMode"
                      name="englishMode"
                      disabled={isReadOnly}
                      className={INPUT_CLASS}
                    >
                      <option value="NOT_APPLICABLE">No aplica</option>
                      <option value="CURRICULAR">Curricular (parte del plan de estudios)</option>
                      <option value="EXTRACURRICULAR">Extracurricular</option>
                    </Field>
                    {values.englishMode !== "NOT_APPLICABLE" && (
                      <div>
                        <label
                          htmlFor="englishPassingGrade"
                          className="mb-1 block text-xs text-muted"
                        >
                          Nota mínima aprobatoria de inglés
                        </label>
                        <Field
                          id="englishPassingGrade"
                          name="englishPassingGrade"
                          type="number"
                          min={0.01}
                          max={5}
                          step="0.01"
                          {...positiveNumericInputProps()}
                          disabled={isReadOnly}
                          placeholder={`Ej. ${values.passingGrade}`}
                          className={INPUT_CLASS}
                        />
                        <ErrorMessage
                          name="englishPassingGrade"
                          component="p"
                          className="mt-1 text-xs text-danger-ink"
                        />
                      </div>
                    )}
                  </div>

                  {/* Méritos */}
                  <div className="flex items-center rounded-control border border-line bg-canvas p-3.5">
                    <label className="flex items-center gap-2 text-sm font-medium text-ink">
                      <Field
                        type="checkbox"
                        name="tracksMerits"
                        disabled={isReadOnly}
                        className="h-4 w-4 accent-secondary"
                      />
                      Registrar méritos académicos / reconocimientos
                    </label>
                  </div>
                </div>
              </div>

              {/* Paso 4 · Cortes o notas del promedio */}
              {values.modelType === "CUTOFFS" ? (
                <div className="rounded-panel border border-line bg-surface p-6">
                  <CutsTableField
                    disabled={isReadOnly}
                    title="Paso 4 · Cortes"
                    description="Define los cortes que reportará la IES (de 1 a 6)."
                    itemLabel="Corte"
                    weighted={usesWeights(values)}
                    minItems={1}
                    maxItems={6}
                    showMissingPolicy
                  />
                </div>
              ) : values.singleGradeMode === "AVERAGE" ? (
                <div className="rounded-panel border border-line bg-surface p-6">
                  <CutsTableField
                    disabled={isReadOnly}
                    title="Paso 4 · Notas del promedio"
                    description="Define las notas que se promedian (de 2 a 5)."
                    itemLabel="Nota"
                    weighted={usesWeights(values)}
                    minItems={2}
                    maxItems={5}
                    showMissingPolicy={false}
                  />
                </div>
              ) : null}

              {/* Acciones al pie */}
              <footer className="flex flex-col justify-between gap-4 rounded-panel border border-line bg-surface p-5 lg:flex-row lg:items-end">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsSimulatorOpen(true)}
                    className="inline-flex items-center gap-2 rounded-control border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-primary-soft"
                  >
                    <Calculator className="h-4 w-4 text-success-ink" aria-hidden="true" />
                    Probar con notas
                  </button>

                  <button
                    type="button"
                    disabled={isReadOnly || isSaving}
                    onClick={() => void handleSaveDraft(formik)}
                    className="inline-flex items-center gap-2 rounded-control border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-primary-soft disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {submitAction === "DRAFT"
                      ? "Guardando borrador..."
                      : "Guardar borrador"}
                  </button>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="sm:w-56">
                    <label
                      htmlFor="fromPeriodId"
                      className="mb-1 block text-xs font-medium text-muted"
                    >
                      Asignar a la IES desde el periodo
                    </label>
                    {assignablePeriods.length > 0 ? (
                      <Field
                        as="select"
                        id="fromPeriodId"
                        name="fromPeriodId"
                        disabled={isSaving}
                        className={INPUT_CLASS}
                      >
                        <option value="">Selecciona un periodo...</option>
                        {assignablePeriods.map((period) => (
                          <option key={period.id} value={period.id}>
                            {period.code}
                          </option>
                        ))}
                      </Field>
                    ) : (
                      <p className="rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-muted">
                        No hay periodos abiertos o programados.
                      </p>
                    )}
                    <ErrorMessage
                      name="fromPeriodId"
                      component="p"
                      className="mt-1 text-xs text-danger-ink"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={isSaving || isCurrent}
                    title={isCurrent ? "Esta versión ya rige para la institución" : undefined}
                    onClick={() => void handlePublishAndAssign(formik)}
                    className="inline-flex items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submitAction === "ASSIGN"
                      ? "Asignando..."
                      : isReadOnly
                        ? "Asignar a la institución"
                        : "Publicar y asignar"}
                  </button>
                </div>
              </footer>

              <GradeSimulatorModal
                isOpen={isSimulatorOpen}
                onClose={() => setIsSimulatorOpen(false)}
                config={values}
              />
            </Form>
          );
        }}
      </Formik>
    </section>
  );
}
