import { CheckCircle2, XCircle } from "lucide-react";
import {
  PROMOTION_INDICATOR_LABELS,
  RULE_SOURCE_LABELS,
  formatRuleValue,
} from "../constants/promotions";
import type { EvaluatedPromotionRule } from "../types/promotion.types";

interface RuleListCardProps {
  rules: EvaluatedPromotionRule[];
  title?: string;
}

export function RuleListCard({
  rules,
  title = "Reglas de promoción evaluadas",
}: RuleListCardProps) {
  return (
    <section className="grid gap-2.5 rounded-[18px] border border-line bg-surface-2 p-4">
      <h3 className="text-sm font-bold text-ink">{title}</h3>
      {rules.length === 0 ? (
        <p className="text-sm text-muted">No hay reglas registradas para esta evaluación.</p>
      ) : (
        <ul className="grid gap-2">
          {rules.map((rule, index) => (
            <li
              key={`${rule.ruleId ?? rule.indicator}-${index}`}
              className="flex items-start gap-2.5 rounded-[12px] border border-line bg-surface px-3 py-2.5 text-sm"
            >
              {rule.passed ? (
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-secondary" aria-hidden />
              ) : (
                <XCircle
                  size={18}
                  className={`mt-0.5 shrink-0 ${rule.blocking ? "text-danger" : "text-warning"}`}
                  aria-hidden
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {PROMOTION_INDICATOR_LABELS[rule.indicator] ?? rule.indicator}
                  </span>
                  <span className="text-xs font-medium text-muted">
                    {rule.blocking ? "Bloqueante" : "Informativa"} · {RULE_SOURCE_LABELS[rule.source]}
                  </span>
                </div>
                <p className="tnum mt-0.5 text-xs text-muted">
                  Esperado: {rule.operator} {formatRuleValue(rule.expectedValue)} · Actual:{" "}
                  <strong className="text-ink">{formatRuleValue(rule.actualValue)}</strong>
                </p>
                {rule.message && <p className="mt-1 text-xs text-muted">{rule.message}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
