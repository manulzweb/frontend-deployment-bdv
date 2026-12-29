import { useRemembered } from "~/shared/useRemembered";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useUsuario } from "~/features/auth/session";
import { periodService } from "~/modules/periods/services/periodService";
import { formatDateTime } from "~/modules/students/utils/format";
import { userService } from "~/modules/users/services/userService";
import { Modal } from "~/shared/components/Modal";
import { duration, easeDrawer } from "~/shared/motion";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { PLAN_STATUS_BADGES } from "../constants/status";
import { planService, type PlanVersion } from "../services/planService";
import { versionChanges, versionFields, type VersionNames } from "../utils/versionChanges";

/**
 * "Versiones del plan": each submission to review, newest first, with its outcome, the reviewer's
 * comment and what changed from the previous one. Same layout as the plan form and the audit
 * detail: fixed title and footer, and only the list between them scrolls.
 */
export function PlanVersionsModal({ planId, studentName, activityName, onClose }: {
  planId: string;
  studentName: string;
  activityName: (catalogItemId: string) => string;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<PlanVersion[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const periodCodes = usePeriodCodes();
  const submitters = useSubmitterNames(versions);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    planService.versions(planId, controller.signal).then(
      (loaded) => { if (!controller.signal.aborted) setVersions([...loaded].sort((a, b) => b.version - a.version)); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "No se pudieron cargar las versiones del plan.");
      },
    );
    return () => controller.abort();
  }, [planId, attempt]);

  const names: VersionNames = { activityName, periodCode: (id) => periodCodes.get(id) ?? "—" };
  const count = versions?.length ?? 0;

  return (
    <Modal isOpen onClose={onClose} size="5xl" blurBackdrop fixedHeader fixedHeight bodyClassName="bg-surface"
      title="Versiones del plan"
      description={versions ? `${studentName} · ${count} envío${count === 1 ? "" : "s"} a revisión` : studentName}>
      {/* The gutter is kept even without a scrollbar, so unfolding a version never shifts the width. */}
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-contain px-6 pt-5 pb-6 [scrollbar-gutter:stable]">
        {error ? (
          <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
        ) : !versions ? (
          <div role="status" aria-label="Cargando versiones" className="grid gap-3">
            {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-36 w-full" />)}
          </div>
        ) : versions.length === 0 ? (
          <EmptyState title="El plan aún no tiene versiones" description="Se guarda una versión cada vez que el plan se envía a revisión." />
        ) : (
          versions.map((version, index) => (
            <VersionCard key={version.id} version={version} previous={versions[index + 1]} current={index === 0}
              submitter={submitters.get(version.submittedById)} names={names} />
          ))
        )}
      </div>
      <div className="modal-footer shrink-0">
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
      </div>
    </Modal>
  );
}

function VersionCard({ version, previous, current, submitter, names }: {
  version: PlanVersion; previous?: PlanVersion; current: boolean; submitter?: string; names: VersionNames;
}) {
  const [showContent, setShowContent] = useRemembered(`plan-version:${version.id}`, false);
  const reduceMotion = useReducedMotion();
  // Same timing as the detail panels (plan, beneficiary) sliding in.
  const unfold = { duration: reduceMotion ? 0 : duration.large, ease: easeDrawer };
  const changes = version.content && previous?.content ? versionChanges(previous.content, version.content, names) : null;
  const rejected = version.status === "REJECTED";
  const contentId = `version-${version.id}-content`;

  return (
    <article aria-label={`Versión ${version.version}`} className="rounded-[16px] border border-line bg-surface px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 className="font-display text-[17px] font-bold text-ink">Versión {version.version}</h3>
        <StatusBadge status={version.status} options={PLAN_STATUS_BADGES} dot={false} />
        {current && <span className="ml-auto text-xs font-semibold text-muted">Actual</span>}
      </div>
      <p className="mt-1 text-[13px] text-muted">
        Enviada el {formatDateTime(version.submittedAt)}{submitter ? ` · ${submitter}` : ""}
      </p>

      {version.comment?.trim() && (
        rejected ? (
          <div className="mt-3 rounded-[12px] border border-danger/30 bg-danger-soft px-3.5 py-2.5">
            <p className="text-xs font-semibold text-danger">Observaciones del rechazo</p>
            <p className="mt-1 text-sm whitespace-pre-line text-ink [overflow-wrap:anywhere]">{version.comment}</p>
          </div>
        ) : (
          <p className="mt-3 text-sm whitespace-pre-line [overflow-wrap:anywhere]">
            <span className="font-semibold">Comentario de la revisión:</span> {version.comment}
          </p>
        )
      )}

      {changes && (
        <section aria-label={`Cambios frente a la versión ${previous?.version}`} className="mt-3">
          <p className="text-xs font-semibold text-muted">Cambios frente a la versión {previous?.version}</p>
          {changes.length === 0 ? (
            <p className="mt-1 text-sm text-muted">Se reenvió sin cambios en el contenido.</p>
          ) : (
            <dl className="mt-1.5 grid gap-1.5">
              {changes.map(({ label, before, after }) => (
                <div key={label} className="grid gap-x-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <dt className="text-muted">{label}</dt>
                  <dd className="whitespace-pre-line [overflow-wrap:anywhere]">
                    <span className="text-muted line-through decoration-muted/60">{before}</span>
                    <span aria-hidden className="mx-1.5 text-muted">→</span>
                    <span className="sr-only"> cambió a </span>
                    <span className="font-semibold">{after}</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      )}

      {version.content ? (
        <>
          <button type="button" aria-expanded={showContent} aria-controls={contentId} onClick={() => setShowContent((open) => !open)}
            className="mt-3 inline-flex items-center gap-1 rounded-[8px] text-sm font-semibold text-secondary hover:underline">
            <motion.span aria-hidden className="inline-flex" animate={{ rotate: showContent ? 180 : 0 }} transition={unfold}>
              <ChevronDown size={16} />
            </motion.span>
            {showContent ? "Ocultar plan enviado" : "Ver plan enviado"}
          </button>
          <AnimatePresence initial={false}>
          {showContent && (
            // The height animates on a wrapper without padding, so it closes all the way to 0.
            <motion.div key="content" className="overflow-hidden"
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              transition={unfold}>
            <dl id={contentId} className="mt-2 grid gap-x-5 gap-y-2.5 rounded-[12px] bg-surface-2 px-3.5 py-3 sm:grid-cols-2">
              {versionFields(version.content, names).map(({ label, value }) => (
                <div key={label} className={`min-w-0 ${label === "Actividades" || label === "Observaciones" ? "sm:col-span-2" : ""}`}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium whitespace-pre-line [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
            </motion.div>
          )}
          </AnimatePresence>
        </>
      ) : (
        <p className="mt-3 text-[13px] text-muted">Esta versión no guardó una copia del contenido enviado.</p>
      )}
    </article>
  );
}

function usePeriodCodes(): ReadonlyMap<string, string> {
  const [codes, setCodes] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let active = true;
    periodService.getAll().then(
      (periods) => { if (active) setCodes(new Map(periods.map((period) => [period.id, period.code]))); },
      () => undefined,
    );
    return () => { active = false; };
  }, []);
  return codes;
}

/**
 * Names of who sent each version. The signed-in user is known; the others are requested once,
 * and left out when the user may not read them (an operator cannot list users).
 */
function useSubmitterNames(versions: PlanVersion[] | null): ReadonlyMap<string, string> {
  const me = useUsuario();
  const ids = useMemo(() => [...new Set((versions ?? []).map((v) => v.submittedById))], [versions]);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let active = true;
    const known = new Map<string, string>(me ? [[me.id, me.nombre]] : []);
    setNames(new Map(known));
    if (!me?.permisos.includes("usuarios:gestionar")) return;
    const missing = ids.filter((id) => !known.has(id));
    void Promise.all(missing.map((id) => userService.get(id).then((user) => [id, user.name.trim()] as const, () => null)))
      .then((loaded) => {
        if (!active) return;
        for (const entry of loaded) if (entry?.[1]) known.set(entry[0], entry[1]);
        setNames(new Map(known));
      });
    return () => { active = false; };
  }, [ids, me]);
  return names;
}
