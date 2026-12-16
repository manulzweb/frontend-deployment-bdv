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
import { GRADING_MODEL_API_MISSING, gradingModelService } from "../services/gradingModelService";
import type {
  GradingModelVersion,
  GradingModelVersionFormValues,
  VersionStatus,
} from "../types/gradingModel.types";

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

const DEFAULT_VALUES: GradingModelVersionFormValues = {
  code: "MOD-01",
  name: "Modelo de calificación general",
  modelType: "CUTOFFS",
  gradeType: "WEIGHTED",
  projectProgress: false,
  missingCutoffPolicy: "EXCLUDE",
  scaleMin: 0,
  scaleMax: 5,
  decimals: 2,
  passingGrade: 3,
  riskThreshold: 3.4,
  periodicity: "SEMIANNUAL",
  tracksAttendance: false,
  minAttendancePct: null,
  englishMode: "NOT_APPLICABLE",
  englishPassingGrade: null,
  tracksMerits: false,
  tracksFailedSubjects: false,
  maxFailedSubjects: null,
  components: [
    { position: 1, name: "Corte 1", weightPct: 30, required: true },
    { position: 2, name: "Corte 2", weightPct: 30, required: true },
    { position: 3, name: "Corte 3", weightPct: 40, required: true },
  ],
  fromPeriodId: "",
  programId: null,
  status: "DRAFT",
};

function mapVersionToFormValues(
  version: GradingModelVersion,
): GradingModelVersionFormValues {
  return {
    code: version.code ?? "",
    name: version.name ?? "",
    modelType: version.modelType ?? "CUTOFFS",
    gradeType: version.gradeType ?? "WEIGHTED",
    projectProgress: version.projectProgress ?? false,
    missingCutoffPolicy: version.missingCutoffPolicy ?? "EXCLUDE",
    scaleMin: version.scaleMin ?? 0,
    scaleMax: version.scaleMax ?? 5,
    decimals: version.decimals ?? 2,
    passingGrade: version.passingGrade ?? 3,
    riskThreshold: version.riskThreshold ?? 3.4,
    periodicity: version.periodicity ?? "SEMIANNUAL",
    tracksAttendance: Boolean(version.tracksAttendance),
    minAttendancePct: version.minAttendancePct ?? null,
    englishMode: version.englishMode ?? "NOT_APPLICABLE",
    englishPassingGrade: version.englishPassingGrade ?? null,
    tracksMerits: Boolean(version.tracksMerits),
    tracksFailedSubjects: Boolean(version.tracksFailedSubjects),
    maxFailedSubjects: version.maxFailedSubjects ?? null,
    components:
      version.components && version.components.length > 0
        ? version.components.map((comp, idx) => ({
            id: comp.id,
            position: comp.position ?? idx + 1,
            name: comp.name,
            weightPct: Number(comp.weightPct) || 0,
            required: Boolean(comp.required),
          }))
        : DEFAULT_VALUES.components,
    fromPeriodId: version.fromPeriodId ?? "",
    programId: version.programId ?? null,
    status: version.status ?? "DRAFT",
  };
}

function normalizePayload(
  values: GradingModelVersionFormValues,
  targetStatus: VersionStatus,
): GradingModelVersionFormValues {
  return {
    ...values,
    code: values.code.trim(),
    name: values.name.trim(),
    status: targetStatus,
    projectProgress:
      values.modelType === "CUTOFFS" ? Boolean(values.projectProgress) : null,
    minAttendancePct: values.tracksAttendance
      ? Number(values.minAttendancePct)
      : null,
    maxFailedSubjects: values.tracksFailedSubjects
      ? Number(values.maxFailedSubjects)
      : null,
    englishPassingGrade:
      values.englishMode !== "NOT_APPLICABLE"
        ? Number(values.englishPassingGrade)
        : null,
    components:
      values.modelType === "CUTOFFS"
        ? values.components.map((comp, idx) => ({
            ...comp,
            position: idx + 1,
            name: comp.name.trim(),
            weightPct: Number(comp.weightPct) || 0,
          }))
        : [],
    fromPeriodId: values.fromPeriodId.trim(),
    programId: values.programId || null,
  };
}

function markAllTouched(
  values: GradingModelVersionFormValues,
): FormikTouched<GradingModelVersionFormValues> {
  return {
    code: true,
    name: true,
    modelType: true,
    gradeType: true,
    missingCutoffPolicy: true,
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
  const [versions, setVersions] = useState<GradingModelVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    null,
  );
  const [draftInitialValues, setDraftInitialValues] =
    useState<GradingModelVersionFormValues>(DEFAULT_VALUES);
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [submitAction, setSubmitAction] = useState<VersionStatus | null>(null);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [apiMissing, setApiMissing] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    const [instResult, modelsResult, periodsResult] = await Promise.allSettled([
      institutionService.getById(institutionId),
      gradingModelService.getByInstitution(institutionId),
      periodService.getAll(),
    ]);

    if (instResult.status === "fulfilled") {
      setInstitution(instResult.value);
    } else {
      setLoadError(
        instResult.reason instanceof Error
          ? instResult.reason.message
          : "No se pudo cargar la información de la institución.",
      );
    }

    if (modelsResult.status === "fulfilled") {
      const list = Array.isArray(modelsResult.value) ? modelsResult.value : [];
      setVersions(list);
      if (list.length > 0) {
        const preferred =
          list.find((item) => item.status === "DRAFT") ?? list[0];
        setSelectedVersionId(preferred.id);
        setDraftInitialValues(mapVersionToFormValues(preferred));
      } else {
        setSelectedVersionId(null);
        setDraftInitialValues(DEFAULT_VALUES);
      }
    } else if (
      modelsResult.reason instanceof ApiError &&
      modelsResult.reason.status === 404
    ) {
      setApiMissing(true);
    } else {
      setLoadError((prev) =>
        prev ??
        (modelsResult.reason instanceof Error
          ? modelsResult.reason.message
          : "No se pudo cargar el modelo de calificación."),
      );
    }

    if (periodsResult.status === "fulfilled") {
      setPeriods(periodsResult.value);
    }

    setIsLoading(false);
  }, [institutionId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeVersion = useMemo(
    () => versions.find((v) => v.id === selectedVersionId) ?? null,
    [versions, selectedVersionId],
  );

  const currentStatus: VersionStatus = activeVersion?.status ?? "DRAFT";
  const isReadOnly = Boolean(activeVersion && activeVersion.status !== "DRAFT");

  const handleSelectVersion = (versionId: string) => {
    const found = versions.find((v) => v.id === versionId);
    if (!found) return;
    setFeedbackMessage(null);
    setSelectedVersionId(found.id);
    setDraftInitialValues(mapVersionToFormValues(found));
  };

  const handleCloneAsDraft = () => {
    if (!activeVersion) return;
    setFeedbackMessage(null);
    setSelectedVersionId(null);
    setDraftInitialValues({
      ...mapVersionToFormValues(activeVersion),
      status: "DRAFT",
      fromPeriodId: "",
      components: activeVersion.components.map((comp, idx) => ({
        position: comp.position ?? idx + 1,
        name: comp.name,
        weightPct: Number(comp.weightPct) || 0,
        required: Boolean(comp.required),
      })),
    });
  };

  const handleActionSubmit = async (
    targetStatus: VersionStatus,
    formik: FormikProps<GradingModelVersionFormValues>,
  ) => {
    if (isReadOnly) return;

    setFeedbackMessage(null);
    formik.setStatus(null);
    const candidate = normalizePayload(formik.values, targetStatus);

    const validationErrors = (await formik.validateForm(
      candidate,
    )) as FormikErrors<GradingModelVersionFormValues>;

    if (Object.keys(validationErrors).length > 0) {
      formik.setTouched(markAllTouched(candidate), false);
      formik.setErrors(validationErrors);
      return;
    }

    setSubmitAction(targetStatus);
    try {
      let saved: GradingModelVersion;
      if (selectedVersionId) {
        saved = await gradingModelService.updateVersion(
          institutionId,
          selectedVersionId,
          candidate,
        );
      } else {
        saved = await gradingModelService.createVersion(
          institutionId,
          candidate,
        );
      }

      if (targetStatus === "PUBLISHED" && saved.status !== "PUBLISHED") {
        saved = await gradingModelService.publishVersion(
          institutionId,
          saved.id,
          {
            fromPeriodId: candidate.fromPeriodId,
            programId: candidate.programId,
          },
        );
      }

      setFeedbackMessage(
        targetStatus === "PUBLISHED"
          ? "Modelo publicado correctamente."
          : "Borrador guardado correctamente.",
      );
      await loadData();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        formik.setFieldError(
          "code",
          "Ya existe una versión o modelo con este código",
        );
      } else if (error instanceof Error) {
        formik.setStatus(error.message);
      } else {
        formik.setStatus(
          "No se pudo guardar el modelo de calificación. Intenta nuevamente.",
        );
      }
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
              <StatusBadge
                status={currentStatus}
                options={VERSION_STATUS_BADGES}
              />
            </div>
            <p className="mt-1 text-sm text-muted">
              {institution
                ? `${institution.name} · NIT ${institution.taxId}`
                : `Institución ID: ${institutionId}`}
            </p>
          </div>

          {versions.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="version-selector"
                className="text-xs font-medium text-muted"
              >
                Versión:
              </label>
              <select
                id="version-selector"
                value={selectedVersionId ?? ""}
                onChange={(e) => handleSelectVersion(e.target.value)}
                className="rounded-control border border-line bg-surface px-3 py-1.5 text-sm text-ink focus:border-secondary focus:outline-none"
              >
                {!selectedVersionId && (
                  <option value="">Nuevo borrador sin guardar</option>
                )}
                {versions.map((version, idx) => (
                  <option key={version.id} value={version.id}>
                    {version.code} (v{version.version ?? versions.length - idx}) —{" "}
                    {VERSION_STATUS_BADGES[version.status].label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </header>
      </div>

      {apiMissing && (
        <div role="status" className="rounded-control border border-risk-mod/30 bg-risk-mod/10 px-4 py-3 text-sm text-ink">
          {GRADING_MODEL_API_MISSING}
        </div>
      )}

      {loadError && (
        <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-danger-ink">
          {loadError}
        </div>
      )}

      {feedbackMessage && (
        <div className="rounded-control border border-secondary/30 bg-secondary-soft px-4 py-3 text-sm text-success-ink">
          {feedbackMessage}
        </div>
      )}

      {isReadOnly && (
        <div className="flex flex-col justify-between gap-3 rounded-panel border border-line bg-primary-soft/40 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-sm text-ink">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <p>
              Esta versión está <strong>publicada y congelada</strong> (solo
              lectura). Para realizar cambios, crea una nueva versión en
              borrador.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloneAsDraft}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-control bg-primary px-3.5 py-2 text-xs font-medium text-on-primary transition-opacity hover:opacity-90"
          >
            <CopyPlus className="h-4 w-4" />
            Crear nueva versión borrador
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
              {status && (
                <div className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-danger-ink">
                  {status}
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
                      disabled={isReadOnly}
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
                      disabled={isReadOnly}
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
                      } ${isReadOnly ? "cursor-not-allowed opacity-70" : ""}`}
                    >
                      <Field
                        type="radio"
                        name="modelType"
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

                  <label className="inline-flex items-center gap-2 text-sm text-ink">
                    <Field
                      type="checkbox"
                      name="projectProgress"
                      disabled={isReadOnly}
                      className="h-4 w-4 accent-secondary"
                    />
                    Proyectar avance parcial durante el periodo
                  </label>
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
                      step="0.01"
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
                      step="0.01"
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
                      max={4}
                      step={1}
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
                      step="0.01"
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
                      step="0.01"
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
                          step={1}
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
                          step="0.01"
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

              {/* Paso 4 · Cortes */}
              {values.modelType === "CUTOFFS" && (
                <div className="rounded-panel border border-line bg-surface p-6">
                  <CutsTableField disabled={isReadOnly} />
                </div>
              )}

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
                    onClick={() => handleActionSubmit("DRAFT", formik)}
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
                      Publicar desde periodo
                    </label>
                    {periods.length > 0 ? (
                      <Field
                        as="select"
                        id="fromPeriodId"
                        name="fromPeriodId"
                        disabled={isReadOnly || isSaving}
                        className={INPUT_CLASS}
                      >
                        <option value="">Selecciona un periodo...</option>
                        {periods.map((period) => (
                          <option key={period.id} value={period.id}>
                            {period.code}
                          </option>
                        ))}
                      </Field>
                    ) : (
                      <p className="rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-muted">
                        No hay periodos académicos creados.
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
                    disabled={isReadOnly || isSaving}
                    onClick={() => handleActionSubmit("PUBLISHED", formik)}
                    className="inline-flex items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submitAction === "PUBLISHED"
                      ? "Publicando..."
                      : "Publicar modelo"}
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
