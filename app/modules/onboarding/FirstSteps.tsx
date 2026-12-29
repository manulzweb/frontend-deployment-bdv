import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useUsuario } from "~/features/auth/session";
import { Button, ErrorState, Skeleton, Surface } from "~/shared/ui/primitives";
import { adminSteps, guideKey, hasGuide, SUPERVISOR_STEPS, type GuideStep, type Progress } from "./guides";
import { loadProgress } from "./progress";

function readHidden(key: string) {
  try { return localStorage.getItem(key) === "hidden"; } catch { return false; }
}
function writeHidden(key: string, hidden: boolean) {
  try { if (hidden) localStorage.setItem(key, "hidden"); else localStorage.removeItem(key); } catch { /* private mode: it shows again */ }
}

/** Guide of the first sign-in for the administrator and the supervisor. */
export function FirstSteps() {
  const user = useUsuario();
  if (!user || !hasGuide(user.rol)) return null;
  return <Guide key={user.id} storageKey={guideKey(user.id)} admin={user.rol === "ADMIN"} />;
}

function Guide({ storageKey, admin }: { storageKey: string; admin: boolean }) {
  // Unknown until the browser answers: the server render must not flash the guide.
  const [hidden, setHidden] = useState<boolean>();
  useEffect(() => setHidden(readHidden(storageKey)), [storageKey]);
  const toggle = (next: boolean) => { writeHidden(storageKey, next); setHidden(next); };

  if (hidden === undefined) return null;
  if (hidden)
    return <div className="flex justify-end"><Button variant="ghost" onClick={() => toggle(false)}>Ver primeros pasos</Button></div>;
  return admin
    ? <AdminGuide onHide={() => toggle(true)} />
    : <Steps title="Bienvenida: qué puedes hacer" steps={SUPERVISOR_STEPS} onHide={() => toggle(true)} />;
}

function AdminGuide({ onHide }: { onHide: () => void }) {
  const [progress, setProgress] = useState<Progress>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    loadProgress(controller.signal).then(setProgress, () => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  if (failed) return <ErrorState message="No pudimos revisar tu avance." onRetry={retry} />;
  if (!progress) return <Skeleton className="h-40 rounded-xl" />;
  const steps = adminSteps(progress);
  // Everything is set up: the guide has nothing left to say.
  if (steps.every((step) => step.done)) return null;
  return <Steps title="Primeros pasos" steps={steps} onHide={onHide} />;
}

function Steps({ title, steps, onHide }: { title: string; steps: GuideStep[]; onHide: () => void }) {
  const navigate = useNavigate();
  const next = steps.find((step) => !step.done)?.id;
  // The next pending step starts open; the person may open any other.
  const [chosen, setChosen] = useState<string>();
  const open = chosen ?? next;
  const tracked = steps.some((step) => step.done !== undefined);
  const done = steps.filter((step) => step.done).length;

  return (
    <Surface aria-labelledby="first-steps-title" className="grid gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="first-steps-title" className="text-[20px]">{title}</h2>
          {tracked && <p className="text-[14px] text-muted">{done} de {steps.length} listos</p>}
        </div>
        <Button variant="ghost" onClick={onHide}>No mostrar más</Button>
      </div>
      {tracked && <progress className="h-2 w-full" max={steps.length} value={done} aria-label="Avance de los primeros pasos" />}
      <ol className="grid gap-2">
        {steps.map((step, index) => (
          <li key={step.id} className="rounded-[14px] border border-line">
            <button type="button" className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={open === step.id}
              onClick={() => setChosen(open === step.id ? "" : step.id)}>
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-ink font-semibold">
                {step.done ? <Check size={17} aria-label="Listo" /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{step.title}</span>
                <span className="block text-[14px] text-muted">{step.why}</span>
              </span>
              <ChevronDown size={18} aria-hidden className={open === step.id ? "shrink-0 rotate-180 text-faint" : "shrink-0 text-faint"} />
            </button>
            {open === step.id && (
              <div className="grid gap-3 px-3 pb-3 sm:pl-14">
                <ol className="list-decimal pl-5 text-[15px] leading-relaxed">
                  {step.how.map((line) => <li key={line}>{line}</li>)}
                </ol>
                <div className="flex flex-col gap-2 sm:flex-row">
                  {step.actions.map((action, position) => (
                    <Button key={action.to + action.label} variant={position ? "secondary" : "primary"} onClick={() => void navigate(action.to)}>{action.label}</Button>
                  ))}
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </Surface>
  );
}
