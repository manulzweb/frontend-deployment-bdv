import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { CalendarClock, CheckCircle2, ChevronRight, ClipboardList, History, Info, Lock, Send } from "lucide-react";
import { toast } from "sonner";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { displayWindowName, formatDisplayDate } from "~/modules/periods/utils/date";
import { formatDateTime } from "~/modules/students/utils/format";
import { ApiError } from "~/shared/api/httpClient";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { SelfReportsManagementView } from "./SelfReportsManagementView";
import { StudentSelfReportModal } from "./StudentSelfReportModal";
import {
  selfReportService,
  type SelfReportAvailability,
  type SelfReportQuestion,
  type SelfReportSummary,
  type SubmitSelfReportAnswer,
} from "./selfReportService";

function isQuestionVisible(
  question: SelfReportQuestion,
  selectedOptions: Record<string, string>,
): boolean {
  if (!question.conditionOptionId) return true;
  return Object.values(selectedOptions).includes(question.conditionOptionId);
}

export function SelfReportPage() {
  const user = useUsuario();
  if (tienePermiso(user, "autorreporte:diligenciar")) {
    return <StudentSelfReportView />;
  }
  if (tienePermiso(user, "reportes:ver") && user?.rol !== "ESTUDIANTE") {
    return <SelfReportsManagementView />;
  }
  return (
    <div className="grid gap-5">
      <PageHeader title="Autorreporte" subtitle="Espacio exclusivo para estudiantes beneficiarios." />
      <EmptyState
        title="No tienes acceso a este formulario"
        description="El diligenciamiento de autorreportes está habilitado únicamente para cuentas con rol de estudiante."
      />
    </div>
  );
}

function StudentSelfReportView() {
  const [availability, setAvailability] = useState<SelfReportAvailability | null>(null);
  const [history, setHistory] = useState<SelfReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [opened, setOpened] = useState<SelfReportSummary | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [availabilityResult, historyResult] = await Promise.allSettled([
        selfReportService.getAvailability(signal),
        selfReportService.list(1, 20, signal),
      ]);
      if (signal?.aborted) return;
      if (historyResult.status === "fulfilled") {
        setHistory(historyResult.value.data);
        setHistoryError(null);
      } else {
        setHistory([]);
        setHistoryError(
          historyResult.reason instanceof Error
            ? historyResult.reason.message
            : "No se pudo consultar el historial de autorreportes.",
        );
      }
      if (availabilityResult.status === "rejected") throw availabilityResult.reason;
      setAvailability(availabilityResult.value);
    } catch (cause) {
      if (signal?.aborted) return;
      setError(cause instanceof Error ? cause.message : "No se pudo consultar el autorreporte.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const visibleQuestions = useMemo(
    () => (availability?.form?.questions ?? []).filter((q) => isQuestionVisible(q, selectedOptions)),
    [availability?.form?.questions, selectedOptions],
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!availability?.form) return;

    const answers: SubmitSelfReportAnswer[] = [];
    for (const question of visibleQuestions) {
      if (question.responseType === "OPEN_TEXT") {
        const value = (textAnswers[question.id] ?? "").trim();
        if (question.required && !value) {
          toast.error("Responde todas las preguntas obligatorias antes de enviar.");
          return;
        }
        if (value) answers.push({ questionId: question.id, text: value });
      } else {
        const optionId = selectedOptions[question.id];
        if (question.required && !optionId) {
          toast.error("Responde todas las preguntas obligatorias antes de enviar.");
          return;
        }
        if (optionId) answers.push({ questionId: question.id, optionId });
      }
    }

    if (answers.length === 0) {
      toast.error("Debes responder al menos una pregunta.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await selfReportService.submit({
        formId: availability.form.id,
        answers,
      });
      toast.success("Autorreporte enviado correctamente.");
      setSelectedOptions({});
      setTextAnswers({});
      setHistoryError(null);
      setAvailability((current) =>
        current
          ? {
            ...current,
            status: "ALREADY_SUBMITTED",
            submission: {
              id: created.id,
              trend: created.trend,
              submittedAt: created.submittedAt,
            },
          }
          : current,
      );
      setHistory((current) => [created, ...current.filter((item) => item.id !== created.id)]);
    } catch (cause) {
      const message =
        cause instanceof ApiError
          ? cause.message
          : "No se pudo enviar el autorreporte. Intenta nuevamente.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Autorreporte"
        subtitle="Cuéntanos cómo vas este semestre. Tus respuestas ayudan a tu institución a acompañarte a tiempo."
      />

      {loading ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => load()} />
      ) : availability?.status === "AVAILABLE" && availability.form && availability.window ? (
        <Surface className="grid gap-6 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
            <div className="grid gap-1">
              <div className="flex items-center gap-2 text-ink">
                <ClipboardList size={18} aria-hidden />
                <h2 className="text-[18px] font-semibold">
                  Ventana abierta: {displayWindowName(availability.window.windowName)}
                </h2>
              </div>
              <p className="text-[14px] text-muted">
                Disponible hasta el {formatDisplayDate(availability.window.endDate)} · Formulario v{availability.form.version}
              </p>
            </div>
            <span className="dashboard-kpi-badge dashboard-badge-green">Disponible</span>
          </div>

          <form onSubmit={handleSubmit} className="grid gap-6">
            {visibleQuestions.map((question, index) => (
              <fieldset key={question.id} className="grid gap-3">
                <legend className="text-[15px] font-semibold text-ink">
                  {index + 1}. {question.text}
                  {question.required && <span className="ml-1 text-red-600" aria-hidden>*</span>}
                </legend>
                {question.responseType === "OPEN_TEXT" ? (
                  <textarea
                    className="input min-h-[104px] resize-y py-3"
                    maxLength={1000}
                    required={question.required}
                    placeholder="Escribe tu respuesta (máximo 1000 caracteres)"
                    value={textAnswers[question.id] ?? ""}
                    onChange={(event) =>
                      setTextAnswers((current) => ({ ...current, [question.id]: event.target.value }))
                    }
                  />
                ) : question.responseType === "FREQUENCY" || question.responseType === "INTENSITY" ? (
                  <div className="mt-4 overflow-x-auto pb-1">
                    <div className="mx-auto w-full min-w-[320px] max-w-[950px] px-8">
                      <div className="relative h-[76px]">
                        {question.options.length > 1 && (
                          <div
                            aria-hidden
                            className="absolute inset-x-0 top-4 h-1 rounded-full bg-line-strong"
                          />
                        )}
                        {[...question.options].reverse().map((option, index, options) => {
                          const checked = selectedOptions[question.id] === option.id;
                          const position = options.length === 1 ? 50 : (index / (options.length - 1)) * 100;
                          return (
                            <label
                              key={option.id}
                              style={{ left: `${position}%` }}
                              className="absolute top-0 z-10 flex -translate-x-1/2 cursor-pointer flex-col items-center"
                            >
                              <input
                                type="radio"
                                name={`q-${question.id}`}
                                value={option.id}
                                checked={checked}
                                required={question.required}
                                onChange={() =>
                                  setSelectedOptions((current) => ({ ...current, [question.id]: option.id }))
                                }
                                className="peer sr-only"
                              />
                              <span
                                aria-hidden
                                className={`grid size-9 shrink-0 place-items-center rounded-full border-[3px] bg-surface transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${checked ? "border-accent" : "border-line-strong hover:border-accent"
                                  }`}
                              >
                                {checked && <span className="size-6 rounded-full bg-accent" />}
                              </span>
                              <span className="mt-2 w-16 text-center text-[12px] leading-tight text-ink">
                                {option.label}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 mt-3">
                    {question.options.map((option) => {
                      const checked = selectedOptions[question.id] === option.id;
                      return (
                        <label
                          key={option.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-[14px] transition-colors ${checked
                            ? "border-accent bg-primary-soft font-medium text-ink"
                            : "border-line bg-surface text-ink hover:border-line-strong"
                            }`}
                        >
                          <input
                            type="radio"
                            name={`q-${question.id}`}
                            value={option.id}
                            checked={checked}
                            required={question.required}
                            onChange={() =>
                              setSelectedOptions((current) => ({ ...current, [question.id]: option.id }))
                            }
                            className="peer sr-only"
                          />
                          <span
                            aria-hidden
                            className="size-4 shrink-0 rounded-full border-2 border-line-strong bg-surface transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
                          />
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-[13px] text-muted">
                Solo puedes enviar una respuesta por ventana. Verifica tus respuestas antes de confirmar.
              </p>
              <Button type="submit" disabled={submitting}>
                <Send size={16} aria-hidden />
                {submitting ? "Enviando…" : "Enviar autorreporte"}
              </Button>
            </div>
          </form>
        </Surface>
      ) : availability?.status === "ALREADY_SUBMITTED" && availability.window ? (
        <Surface className="grid gap-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-accent">
                <CheckCircle2 size={20} aria-hidden />
              </span>
              <div className="grid gap-1">
                <h2 className="text-[18px] font-semibold">
                  Ya enviaste tu autorreporte de {displayWindowName(availability.window.windowName)}
                </h2>
                <p className="text-[14px] text-muted">
                  Registrado el {availability.submission ? formatDateTime(availability.submission.submittedAt) : "—"}.
                </p>
              </div>
            </div>
          </div>
        </Surface>
      ) : availability?.status === "NO_OPEN_WINDOW" ? (
        <Surface className="p-6">
          <EmptyState
            icon={<CalendarClock size={22} aria-hidden />}
            title="No hay una ventana de autorreporte abierta"
            description="Cuando el programa habilite la siguiente fecha de autorreporte, podrás responder el formulario desde aquí."
          />
          <div className="mt-4 flex justify-center">
            <Link to="/periodos" className="text-sm font-semibold text-secondary hover:underline">
              Consultar fechas en Periodos académicos →
            </Link>
          </div>
        </Surface>
      ) : availability?.status === "FORM_NOT_READY" ? (
        <Surface className="p-6">
          <EmptyState
            icon={<Info size={22} aria-hidden />}
            title="El formulario aún está en preparación"
            description="La ventana está prevista, pero el equipo del programa todavía está terminando de configurar el formulario."
          />
        </Surface>
      ) : (
        <Surface className="p-6">
          <EmptyState
            icon={<Lock size={22} aria-hidden />}
            title="No estás habilitado para responder este autorreporte"
            description="Si consideras que esto es un error, comunícate con el encargado de la beca en tu institución."
          />
        </Surface>
      )}

      <section aria-labelledby="self-report-history-title" className="grid gap-3">
        <div className="flex items-center gap-2 px-1">
          <History size={18} aria-hidden className="text-muted" />
          <h2 id="self-report-history-title" className="text-[18px] font-semibold">
            Mis autorreportes anteriores
          </h2>
        </div>
        {loading ? (
          <Skeleton className="h-28 rounded-2xl" />
        ) : history.length > 0 ? (
          <div className="list-group">
            {/* The trend is left out on purpose: see docs/autoreporte/historial-emocional-del-estudiante.md */}
            {history.map((item) => (
              <button key={item.id} type="button" className="list-row press" onClick={() => setOpened(item)}>
                <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-primary-soft text-ink">
                  <ClipboardList size={18} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">
                    {displayWindowName(item.windowName)}
                  </span>
                  <span className="block truncate text-[13px] text-muted">
                    Enviado el {formatDateTime(item.submittedAt)}
                  </span>
                </span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
              </button>
            ))}
          </div>
        ) : historyError ? (
          <div className="grid gap-2">
            <ErrorState message={historyError} onRetry={() => load()} />
          </div>
        ) : (
          <Surface className="p-5">
            <EmptyState
              title="Aún no tienes autorreportes registrados"
              description="Cada vez que envíes un autorreporte quedará guardado en este historial."
            />
          </Surface>
        )}
      </section>
      {opened && <StudentSelfReportModal report={opened} onClose={() => setOpened(null)} />}
    </div>
  );
}
