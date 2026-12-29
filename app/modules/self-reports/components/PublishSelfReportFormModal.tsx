import { useEffect, useId, useMemo, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { errorText } from "~/modules/students/utils/errors";
import { Modal } from "~/shared/components/Modal";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import {
  buildConditionMaps,
  selfReportFormService,
  toggleQuestionWithDependencies,
  validateFormDraft,
  type BankQuestion,
  type SelfReportFormDetail,
} from "../selfReportFormService";
import type { SelfReportTrend } from "../selfReportService";
import { SELF_REPORT_TREND_BADGES } from "./SelfReportDetailModal";

interface PublishSelfReportFormModalProps {
  isOpen: boolean;
  activeFormId: string | null;
  onClose: () => void;
  onPublished: (created: SelfReportFormDetail) => void;
}

const DEFAULT_TRENDS: Array<{ trend: SelfReportTrend; minimum: string }> = [
  { trend: "ON_ALERT", minimum: "0" },
  { trend: "NEUTRAL", minimum: "1.5" },
  { trend: "POSITIVE", minimum: "2.5" },
  { trend: "VERY_POSITIVE", minimum: "3.5" },
];

export function PublishSelfReportFormModal({
  isOpen,
  activeFormId,
  onClose,
  onPublished,
}: PublishSelfReportFormModalProps) {
  const submitOnce = useSingleSubmission();
  const scoringToggleId = useId();

  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customizeScoring, setCustomizeScoring] = useState(false);
  const [optionScores, setOptionScores] = useState<Record<string, string>>({});
  const [trendBands, setTrendBands] = useState<Array<{ trend: SelfReportTrend; minimum: string }>>(DEFAULT_TRENDS);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirming(false);
    setSubmitError(null);
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");

    Promise.all([
      selfReportFormService.listQuestions(controller.signal),
      activeFormId ? selfReportFormService.getFormById(activeFormId, controller.signal) : Promise.resolve(null),
    ]).then(
      ([bank, activeDetail]) => {
        if (controller.signal.aborted) return;
        setQuestions(bank);

        const initialScores: Record<string, string> = {};
        for (const q of bank) {
          for (const opt of q.options) {
            initialScores[opt.id] = opt.score !== null ? String(opt.score) : "";
          }
        }
        if (activeDetail) {
          for (const q of activeDetail.questions) {
            for (const opt of q.options) {
              if (opt.score !== null) initialScores[opt.id] = String(opt.score);
            }
          }
          const activeIdSet = new Set(activeDetail.questions.map((q) => q.id));
          const orderedActiveIds = bank.filter((q) => activeIdSet.has(q.id)).map((q) => q.id);
          setSelectedIds(orderedActiveIds);
          if (activeDetail.trendBands && activeDetail.trendBands.length > 0) {
            setTrendBands(
              activeDetail.trendBands.map((band) => ({
                trend: band.trend,
                minimum: String(band.minimum),
              })),
            );
          } else {
            setTrendBands(DEFAULT_TRENDS);
          }
        } else {
          setSelectedIds(bank.map((q) => q.id));
          setTrendBands(DEFAULT_TRENDS);
        }

        setOptionScores(initialScores);
        setCustomizeScoring(false);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(errorText(cause, "No se pudo cargar el banco de preguntas."));
        setLoading(false);
      },
    );

    return () => controller.abort();
  }, [isOpen, activeFormId, attempt]);

  const { parentByQuestionId } = useMemo(() => buildConditionMaps(questions), [questions]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedScoredQuestions = useMemo(
    () => questions.filter((q) => selectedSet.has(q.id) && q.scored),
    [questions, selectedSet],
  );

  const builtScoring = useMemo(() => {
    if (!customizeScoring) return undefined;
    const scores = selectedScoredQuestions.flatMap((q) =>
      q.options.map((opt) => ({
        optionId: opt.id,
        score: Number((optionScores[opt.id] ?? "").replace(",", ".")),
      })),
    );
    const bands = trendBands.map((band) => ({
      trend: band.trend,
      minimum: Number(band.minimum.replace(",", ".")),
    }));
    return { optionScores: scores, trendBands: bands };
  }, [customizeScoring, selectedScoredQuestions, optionScores, trendBands]);

  const validationErrors = useMemo(
    () => (loading || loadError ? [] : validateFormDraft(questions, selectedIds, builtScoring)),
    [loading, loadError, questions, selectedIds, builtScoring],
  );

  function handleToggleQuestion(question: BankQuestion, checked: boolean) {
    setConfirming(false);
    setSubmitError(null);
    const result = toggleQuestionWithDependencies(questions, selectedIds, question.id, checked);
    setSelectedIds(result.selectedIds);
    if (result.autoAddedCodes.length > 0) {
      toast.info(`Se habilitó automáticamente ${result.autoAddedCodes.join(", ")} por dependencia condicional.`);
    }
    if (result.autoRemovedCodes.length > 0) {
      toast.info(`Se desmarcó automáticamente ${result.autoRemovedCodes.join(", ")} porque dependía de ${question.code}.`);
    }
  }

  async function handlePublish() {
    if (validationErrors.length > 0) {
      setSubmitError(validationErrors[0]);
      setConfirming(false);
      return;
    }

    await submitOnce(async () => {
      setPublishing(true);
      setSubmitError(null);
      try {
        const created = await selfReportFormService.publishForm({
          questionIds: selectedIds,
          ...(builtScoring ? { scoring: builtScoring } : {}),
        });
        toast.success(`Versión v${created.version} publicada y activada.`);
        onPublished(created);
      } catch (cause) {
        const msg = errorText(cause, "No se pudo publicar la nueva versión del formulario.");
        setSubmitError(msg);
        setConfirming(false);
        toast.error(msg);
      } finally {
        setPublishing(false);
      }
    });
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="4xl"
      fixedHeader
      bodyClassName="modal-body overflow-y-auto overscroll-contain"
      closeDisabled={publishing}
      title="Publicar nueva versión de autorreporte"
      description="Selecciona las preguntas del banco institucional. El orden oficial y las reglas de obligatoriedad se conservan."
      footer={
        <div className="flex w-full flex-col gap-3">
          {confirming ? (
            <div className="flex flex-col gap-2 rounded-[14px] border border-line bg-surface-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium text-ink">
                ¿Confirmas publicar esta versión? Pasará a ser la única activa para los estudiantes; las anteriores se conservarán en historial.
              </p>
              <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
                <Button
                  variant="secondary"
                  className="w-full sm:w-auto"
                  disabled={publishing}
                  onClick={() => setConfirming(false)}
                >
                  Volver
                </Button>
                <Button
                  variant="primary"
                  className="w-full sm:w-auto"
                  disabled={publishing || validationErrors.length > 0}
                  onClick={() => void handlePublish()}
                >
                  <Check size={16} aria-hidden />
                  {publishing ? "Publicando…" : "Confirmar publicación"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="tnum text-xs text-muted">
                {selectedIds.length} de {questions.length} preguntas habilitadas
              </span>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  variant="secondary"
                  className="w-full sm:w-auto"
                  disabled={publishing}
                  onClick={onClose}
                >
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  className="w-full sm:w-auto"
                  disabled={loading || Boolean(loadError) || validationErrors.length > 0 || publishing}
                  onClick={() => setConfirming(true)}
                >
                  <Sparkles size={16} aria-hidden />
                  Publicar versión
                </Button>
              </div>
            </div>
          )}
        </div>
      }
    >
      {loadError ? (
        <ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
      ) : loading ? (
        <div role="status" aria-label="Cargando banco de preguntas" className="grid gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-[14px]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              Si habilitas una pregunta condicional, su pregunta padre se marcará automáticamente.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setSelectedIds(questions.map((q) => q.id));
                  setConfirming(false);
                }}
              >
                Seleccionar todas
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setSelectedIds([]);
                  setConfirming(false);
                }}
              >
                Limpiar selección
              </Button>
            </div>
          </div>

          <ul className="grid gap-2">
            {questions.map((question) => {
              const checked = selectedSet.has(question.id);
              const dep = parentByQuestionId.get(question.id);

              return (
                <li
                  key={question.id}
                  className={`rounded-[14px] border p-3.5 transition-colors ${
                    checked ? "border-accent bg-primary-soft/50" : "border-line bg-surface-2"
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={publishing}
                      onChange={(event) => handleToggleQuestion(question, event.target.checked)}
                      className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        <strong className="font-semibold text-ink">{question.code}</strong>
                        {question.required && <span>· Obligatoria</span>}
                        {question.scored && <span>· Puntúa</span>}
                        {dep && (
                          <span className="font-medium text-secondary">
                            · Depende de {dep.parent.code} («{dep.option.label}»)
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-sm font-medium text-ink [overflow-wrap:anywhere]">
                        {question.text}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <section className="grid gap-3 rounded-[16px] border border-line bg-surface-2 p-4">
            <label htmlFor={scoringToggleId} className="flex cursor-pointer items-start gap-3">
              <input
                id={scoringToggleId}
                type="checkbox"
                checked={customizeScoring}
                disabled={publishing}
                onChange={(event) => {
                  setCustomizeScoring(event.target.checked);
                  setConfirming(false);
                }}
                className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
              />
              <span>
                <span className="block text-sm font-semibold text-ink">
                  Personalizar puntajes de opciones y rangos de tendencia
                </span>
                <span className="block text-xs text-muted">
                  Si lo dejas desmarcado, se mantienen los puntajes del banco y los rangos de la versión vigente.
                </span>
              </span>
            </label>

            {customizeScoring && (
              <div className="grid gap-4 border-t border-line pt-3">
                <div className="grid gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-muted">
                    Mínimos por tendencia (orden ascendente)
                  </h4>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {trendBands.map((band, index) => (
                      <label key={band.trend} className="grid gap-1">
                        <span className="text-xs font-medium text-ink">
                          {SELF_REPORT_TREND_BADGES[band.trend].label}
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          className="input tnum"
                          value={band.minimum}
                          onChange={(event) => {
                            const val = event.target.value;
                            setTrendBands((prev) =>
                              prev.map((item, idx) => (idx === index ? { ...item, minimum: val } : item)),
                            );
                            setConfirming(false);
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {selectedScoredQuestions.length > 0 && (
                  <div className="grid gap-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-muted">
                      Puntajes por opción (preguntas puntuables seleccionadas)
                    </h4>
                    <div className="grid gap-2.5">
                      {selectedScoredQuestions.map((question) => (
                        <div
                          key={question.id}
                          className="grid gap-2 rounded-[12px] border border-line bg-surface p-3"
                        >
                          <p className="text-xs font-semibold text-ink">
                            {question.code} · {question.text}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {question.options.map((option) => (
                              <label key={option.id} className="grid gap-1">
                                <span className="text-xs text-muted">{option.label}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={999.99}
                                  step="0.01"
                                  className="input tnum"
                                  value={optionScores[option.id] ?? ""}
                                  onChange={(event) => {
                                    const val = event.target.value;
                                    setOptionScores((prev) => ({ ...prev, [option.id]: val }));
                                    setConfirming(false);
                                  }}
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {(validationErrors.length > 0 || submitError) && (
            <div role="alert" className="rounded-[12px] bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {submitError ?? validationErrors[0]}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
