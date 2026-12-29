import { useCallback, useState } from "react";
import { GraduationCap } from "lucide-react";
import { Pager } from "~/modules/periods/components/PeriodData";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { useLoad } from "~/shared/useLoad";
import { Button, EmptyState, ErrorState, Skeleton, Surface } from "~/shared/ui/primitives";
import { improvementPlanText, planStatusText, requirementText, semesterChange } from "./promotionText";
import { studentPromotionService, type StudentPromotion } from "./studentPromotionService";

const RESULTS: StatusBadgeMap<StudentPromotion["result"]> = {
  PROMOTED: { label: "Promovido", variant: "success" },
  EXCEPTION_APPROVED: { label: "Promovido por excepción", variant: "success" },
  NOT_PROMOTED: { label: "No promovido", variant: "danger" },
};

export function PromotionView() {
  const [page, setPage] = useState(1);
  const [plan, setPlan] = useState<StudentPromotion | null>(null);
  const promotions = useLoad(
    useCallback((signal: AbortSignal) => studentPromotionService.page(page, signal), [page]),
    "No se pudieron cargar tus promociones.",
  );
  if (promotions.loading) return <Skeleton className="h-56 rounded-2xl" />;
  if (promotions.error) return <ErrorState message={promotions.error} onRetry={promotions.retry} />;
  if (!promotions.data?.data.length) return (
    <Surface>
      <EmptyState icon={<GraduationCap size={24} aria-hidden />} title="Aún no tienes promociones registradas"
        description="Al terminar cada semestre verás aquí si fuiste promovido al siguiente." />
    </Surface>
  );
  return (
    <div className="grid gap-3">
      {promotions.data.data.map((promotion) => {
        const missing = promotion.result === "NOT_PROMOTED" ? promotion.evaluatedRules.filter((rule) => !rule.passed) : [];
        return (
          <Surface key={promotion.id} className="grid gap-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px]">{promotion.periodCode}</h2>
                <p className="text-[15px]">{semesterChange(promotion)}</p>
                <p className="text-[13px] text-muted">Registrada el {formatDateTime(promotion.createdAt)}</p>
              </div>
              <StatusBadge status={promotion.result} options={RESULTS} />
            </div>
            {missing.length > 0 && (
              <div className="text-[14px]">
                <p className="font-semibold">Requisitos que faltaron</p>
                <ul className="mt-1 list-disc pl-5 text-muted">{missing.map((rule, index) => <li key={index}>{requirementText(rule)}</li>)}</ul>
              </div>
            )}
            {promotion.result === "NOT_PROMOTED" && (
              <Button variant="secondary" className="justify-self-start" onClick={() => setPlan(promotion)}>Ver plan de mejora</Button>
            )}
          </Surface>
        );
      })}
      <Pager meta={promotions.data.meta} onChange={setPage} />
      {plan && <PlanModal promotion={plan} onClose={() => setPlan(null)} />}
    </div>
  );
}

function PlanModal({ promotion, onClose }: { promotion: StudentPromotion; onClose: () => void }) {
  const plan = useLoad(
    useCallback((signal: AbortSignal) => studentPromotionService.improvementPlan(promotion.id, signal), [promotion.id]),
    "No se pudo cargar tu plan de mejora.",
  );
  return (
    <Modal isOpen onClose={onClose} title="Plan de mejora" description={`Semestre ${promotion.previousSemester} · ${promotion.periodCode}`}>
      {plan.loading ? <Skeleton className="h-24 rounded-2xl" />
        : plan.error ? <ErrorState message={plan.error} onRetry={plan.retry} />
        : !plan.data ? <EmptyState title="Esta promoción no tiene plan de mejora" description="Si tienes dudas, consulta con tu institución." />
        : (
          <div className="grid gap-3 text-[15px]">
            <p><strong>Estado:</strong> {planStatusText(plan.data.status)}</p>
            <p className="whitespace-pre-line">{improvementPlanText(plan.data)}</p>
          </div>
        )}
    </Modal>
  );
}
