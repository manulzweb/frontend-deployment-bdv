import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { planDate } from "~/modules/condonation-plans/constants/status";
import { useBeneficiaries } from "~/modules/condonation-plans/hooks/useBeneficiaries";
import { planService, type CondonationPlan } from "~/modules/condonation-plans/services/planService";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { Modal } from "~/shared/components/Modal";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";

/** Plans shown at once; the plans page has the rest. */
const SHOWN = 20;
const LIST_PATH = "/plan-condonacion?estado=IN_REVIEW";

interface Loaded { plans: CondonationPlan[]; total: number }

/**
 * "Revisar planes pendientes" of Inicio: the plans waiting for review in the user scope, of any
 * year, newest first. Opens over the dashboard so its panel keeps its size.
 */
export function PendingPlansModal({ onClose }: { onClose: () => void }) {
  const me = useUsuario();
  const navigate = useNavigate();
  const { nameOf } = useInstitutions(true);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    planService.page({ status: "IN_REVIEW", page: 1, limit: SHOWN }, controller.signal).then(
      ({ data, meta }) => { if (!controller.signal.aborted) setLoaded({ plans: data, total: meta.total }); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "No se pudieron cargar los planes pendientes.");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const ids = useMemo(() => (loaded?.plans ?? []).map((plan) => plan.beneficiaryId), [loaded]);
  const students = useBeneficiaries(ids);
  const studentName = (plan: CondonationPlan) => {
    const found = students.get(plan.beneficiaryId);
    return found ? found.fullName : found === null ? "Beneficiario no disponible" : "Cargando…";
  };
  const canOpenList = puedeNavegar(me, "/plan-condonacion");
  const total = loaded?.total ?? 0;

  return (
    <Modal isOpen onClose={onClose} size="2xl" fixedHeader bodyClassName="bg-surface" title="Planes por revisar"
      description={loaded ? `${total} plan${total === 1 ? "" : "es"} esperando aprobación o rechazo.` : undefined}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
        {canOpenList && (
          <Button onClick={() => navigate(LIST_PATH)}>
            {total > SHOWN ? `Ver los ${total} en planes` : "Revisar en planes"}
          </Button>
        )}
      </>}>
      {/* Only the list scrolls: the title bar and the footer stay in place. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
        {error ? (
          <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
        ) : !loaded ? (
          <div role="status" aria-label="Cargando planes" className="grid gap-2">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        ) : loaded.plans.length === 0 ? (
          <EmptyState title="No hay planes por revisar" description="Cuando un operador envíe un plan a revisión aparecerá aquí." />
        ) : (
          <ul className="grid gap-2">
            {loaded.plans.map((plan) => (
              <li key={plan.id} className="rounded-[12px] border border-line bg-surface-2 px-4 py-3">
                <p className="text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">{studentName(plan)}</p>
                <p className="mt-0.5 text-[13px] text-muted [overflow-wrap:anywhere]">
                  {nameOf(plan.iesId)} · {plan.modality}
                </p>
                <p className="mt-0.5 text-[13px] text-muted">
                  {planDate(plan.startDate)} – {planDate(plan.endDate)}
                  {plan.intensityHours !== null ? ` · ${plan.intensityHours.toLocaleString("es-CO")} h` : ""}
                  {plan.version > 1 ? ` · Versión ${plan.version}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
