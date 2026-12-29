import { useEffect, useMemo, useState } from "react";
import { Copy, Send } from "lucide-react";
import { toast } from "sonner";
import { UnsavedChangesGuard } from "~/modules/grading/components/UnsavedChangesGuard";
import { formatDateTime, plural } from "~/modules/students/utils/format";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button, ErrorState, Skeleton, Surface } from "~/shared/ui/primitives";
import { SELF_REPORT_TREND_BADGES } from "./SelfReportDetailModal";
import {
  questionnaireErrorText, questionnaireService, type BankQuestion, type QuestionnaireForm, type QuestionnaireVersion,
} from "../services/questionnaireService";
import {
  bandRanges, copyScores, hasErrors, initialDraft, parentOf, toggleQuestion, toPayload, TREND_ORDER, validateDraft,
} from "../utils/questionnaire";

interface Data { bank: BankQuestion[]; current: QuestionnaireForm | null; versions: QuestionnaireVersion[] }

const TYPE_LABELS: Record<BankQuestion["responseType"], string> = {
  FREQUENCY: "Frecuencia", INTENSITY: "Intensidad", BINARY: "Sí o no", OPEN_TEXT: "Respuesta abierta",
};
const READY_BADGES: StatusBadgeMap<"READY" | "INCOMPLETE" | "OLD"> = {
  READY: { label: "Lista para responder", variant: "success" },
  INCOMPLETE: { label: "Puntajes incompletos", variant: "warning" },
  OLD: { label: "Formato anterior", variant: "neutral" },
};
const readiness = (version: Pick<QuestionnaireVersion, "answerable" | "scoringComplete">) =>
  !version.answerable ? "OLD" : version.scoringComplete ? "READY" : "INCOMPLETE";

/** Questions, scores and trend bands of the self-report. Nothing is edited in place: each change publishes a version. */
export function QuestionnaireEditor() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setData(null);
    setError("");
    Promise.all([questionnaireService.bank(signal), questionnaireService.current(signal), questionnaireService.versions(signal)]).then(
      ([bank, current, versions]) => { if (!signal.aborted) setData({ bank, current, versions }); },
      (cause: unknown) => { if (!signal.aborted) setError(questionnaireErrorText(cause, "No se pudo cargar el cuestionario.")); },
    );
    return () => controller.abort();
  }, [revision]);

  const reload = () => setRevision((value) => value + 1);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) {
    return <div role="status" aria-label="Cargando cuestionario" className="grid gap-4"><Skeleton className="h-28 w-full" /><Skeleton className="h-96 w-full" /></div>;
  }
  return <EditorForm key={revision} data={data} onPublished={reload} />;
}

function EditorForm({ data: { bank, current, versions }, onPublished }: { data: Data; onPublished: () => void }) {
  const initial = useMemo(() => initialDraft(bank, current), [bank, current]);
  const [draft, setDraft] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const errors = useMemo(() => validateDraft(bank, draft), [bank, draft]);
  const invalid = hasErrors(errors);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const ready = current ? readiness(current) : null;
  const missingScores = Object.keys(errors.scores).length;
  const ranges = !errors.scale && Object.keys(errors.bands).length === 0 ? bandRanges(draft) : null;

  async function publish() {
    try {
      const created = await questionnaireService.publish(toPayload(bank, draft));
      toast.success(`Versión ${created.version} publicada.`);
      onPublished();
    } catch (cause) {
      throw new Error(questionnaireErrorText(cause, "No se pudo publicar la versión. Intenta de nuevo."));
    }
  }

  return (
    <>
      <UnsavedChangesGuard when={dirty} />
      <Surface className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="grid gap-1">
          <h2 className="text-xl">{current ? `Versión vigente: ${current.version}` : "Aún no hay un cuestionario vigente"}</h2>
          {current && <p className="text-[14px] text-muted">{plural(current.questions.length, "pregunta")} · Publicada el {formatDateTime(current.createdAt)}</p>}
          {ready && <StatusBadge status={ready} options={READY_BADGES} />}
          {ready !== "READY" && <p className="text-[14px] text-muted">Los estudiantes no pueden responder hasta que publiques una versión con todos los puntajes.</p>}
        </div>
        <Button disabled={ready === "READY" && !dirty} onClick={() => { setShowErrors(true); if (!invalid) setConfirming(true); }}>
          <Send size={16} aria-hidden />Publicar versión nueva
        </Button>
        {showErrors && invalid && (
          <p role="alert" className="field-error mt-0 w-full">
            {[errors.questions, errors.scale, Object.keys(errors.bands).length ? "Revisa los promedios de las tendencias." : "",
              missingScores ? `Revisa ${plural(missingScores, "puntaje")} de las preguntas.` : ""].filter(Boolean).join(" ")}
          </p>
        )}
      </Surface>

      <Surface className="grid gap-4 p-5 sm:p-6">
        <div>
          <h2 className="text-xl">Tendencias</h2>
          <p className="mt-1 max-w-[75ch] text-[14px] text-muted">
            La tendencia sale del promedio de los puntajes de cada estudiante. Escribe desde qué promedio aplica cada una.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TREND_ORDER.map((trend) => {
            const problem = showErrors ? errors.bands[trend] : "";
            return (
              <label key={trend} className="grid content-start gap-1.5">
                <StatusBadge status={trend} options={SELF_REPORT_TREND_BADGES} />
                <input className="input tnum" inputMode="decimal" autoComplete="off" aria-label={`Promedio mínimo de ${SELF_REPORT_TREND_BADGES[trend].label}`}
                  aria-invalid={Boolean(problem || (showErrors && errors.scale)) || undefined} value={draft.bands[trend]}
                  onChange={(event) => setDraft({ ...draft, bands: { ...draft.bands, [trend]: event.target.value } })} />
                {problem ? <span className="field-error mt-0">{problem}</span> : ranges && <span className="field-hint mt-0">{ranges[trend]}</span>}
              </label>
            );
          })}
        </div>
        {showErrors && errors.scale && <p className="field-error mt-0">{errors.scale}</p>}
      </Surface>

      <Surface className="overflow-hidden p-0">
        <div className="border-b border-line px-5 py-4 lg:pl-8">
          <h2 className="text-xl">Preguntas</h2>
          <p role="status" className="mt-1 text-[14px] text-muted">{draft.enabled.length} de {bank.length} preguntas activas</p>
        </div>
        <ul>
          {bank.map((question) => {
            const enabled = draft.enabled.includes(question.id);
            const parent = parentOf(bank, question);
            const blocked = parent !== null && !draft.enabled.includes(parent.id);
            return (
              <li key={question.id} className="grid gap-3 border-b border-line px-5 py-4 last:border-b-0 lg:pl-8">
                <label className={`flex min-h-11 items-start gap-3 ${blocked ? "" : "cursor-pointer"}`}>
                  <input type="checkbox" className="mt-1 size-5 shrink-0 accent-(--accent)" checked={enabled} disabled={blocked}
                    onChange={() => setDraft({ ...draft, enabled: toggleQuestion(bank, draft.enabled, question.id) })} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className={`block text-[15px] font-semibold ${enabled ? "text-ink" : "text-muted"}`}>{question.code}. {question.text}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">
                      {[TYPE_LABELS[question.responseType], question.required ? "Obligatoria" : "Opcional", question.scored ? "" : "No suma puntaje",
                        parent ? `Depende de ${parent.code}` : ""].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </label>
                {enabled && question.scored && (
                  <div className="flex flex-wrap items-start gap-3 sm:pl-8">
                    {question.options.map((option) => {
                      const problem = showErrors ? errors.scores[option.id] : "";
                      return (
                        <label key={option.id} className="grid w-[calc(50%-6px)] gap-1 sm:w-32">
                          <span className="text-[13px] text-muted">{option.label}</span>
                          <input className="input tnum" inputMode="decimal" autoComplete="off" aria-label={`Puntaje de «${option.label}» en ${question.code}`}
                            aria-invalid={Boolean(problem) || undefined} value={draft.scores[option.id] ?? ""}
                            onChange={(event) => setDraft({ ...draft, scores: { ...draft.scores, [option.id]: event.target.value } })} />
                          {problem && <span className="field-error mt-0">{problem}</span>}
                        </label>
                      );
                    })}
                    <button type="button" className="btn btn-ghost px-3 text-[13px] sm:mt-6"
                      aria-label={`Copiar los puntajes de ${question.code} a las demás preguntas de tipo ${TYPE_LABELS[question.responseType]}`}
                      onClick={() => { setDraft({ ...draft, scores: copyScores(bank, draft, question) }); toast.info(`Puntajes copiados a las preguntas de tipo «${TYPE_LABELS[question.responseType]}».`); }}>
                      <Copy size={16} aria-hidden />Copiar a las del mismo tipo
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Surface>

      {versions.length > 0 && (
        <Surface className="overflow-hidden p-0">
          <h2 className="border-b border-line px-5 py-4 text-xl lg:pl-8">Historial de versiones</h2>
          <ul>
            {versions.map((version) => (
              <li key={version.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-b border-line px-5 py-3.5 last:border-b-0 lg:pl-8">
                <span>
                  <span className="block text-[15px] font-semibold text-ink">Versión {version.version}{version.active && " · Vigente"}</span>
                  <span className="block text-[13px] text-muted">{plural(version.questionCount, "pregunta")} · {formatDateTime(version.createdAt)}</span>
                </span>
                <StatusBadge status={readiness(version)} options={READY_BADGES} />
              </li>
            ))}
          </ul>
        </Surface>
      )}

      <ConfirmationDialog open={confirming} onOpenChange={setConfirming} title="Publicar una versión nueva"
        description={`Tendrá ${plural(draft.enabled.length, "pregunta")} y reemplazará de inmediato a la vigente. Los autorreportes ya enviados no cambian; quien esté respondiendo ahora tendrá que empezar de nuevo.`}
        confirmLabel="Publicar" onConfirm={publish} />
    </>
  );
}
