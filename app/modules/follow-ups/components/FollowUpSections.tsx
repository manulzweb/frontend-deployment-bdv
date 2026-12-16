import { ErrorMessage, Field, useFormikContext } from "formik";
import { RiskBadge } from "~/modules/students/components/RiskBadge";
import type { RiskLevel } from "~/modules/students/types/student.types";
import { FINAL_MOMENT, RATING_OPTIONS, type IndicatorDefinition } from "../constants/followUp";
import type { FollowUpFormValues, GradingModelContext, IndicatorValues } from "../types/followUp.types";
import { componentLabel, formatGrade } from "../utils/followUpPreview";

export const cardClassName = "rounded-xl border border-line bg-surface p-4";
export const inputClassName =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted disabled:cursor-not-allowed disabled:bg-canvas aria-[invalid=true]:border-risk-high";
export const labelClassName = "mb-1.5 block text-xs font-bold text-ink";
const errorClassName = "mt-1 text-xs text-risk-high";

/** Wires `aria-invalid` / `aria-describedby` of a field to its Formik error. */
export function useFieldA11y() {
  const { errors, touched } = useFormikContext<FollowUpFormValues>();
  return (name: string, id: string) => {
    const error = name.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], errors);
    const wasTouched = name.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], touched);
    const invalid = Boolean(error && wasTouched);
    return { id, "aria-invalid": invalid, "aria-describedby": invalid ? `${id}-error` : undefined };
  };
}

export function FieldError({ name, id }: { name: string; id: string }) {
  return <ErrorMessage name={name} render={(message) => <p id={`${id}-error`} className={errorClassName}>{message}</p>} />;
}

interface CutoffPickerProps {
  model: GradingModelContext;
  currentPosition: number | null;
  progress: number | null;
}

const momentClassName = (selected: boolean) =>
  `rounded-lg border px-3 py-2 text-left motion-safe:transition-colors ${
    selected ? "border-secondary/40 bg-secondary-soft" : "border-line bg-canvas hover:border-secondary/30"
  }`;

/** "Momento evaluativo": the cutoffs of the model plus the final grade, one selectable. */
export function CutoffPicker({ model, currentPosition, progress }: CutoffPickerProps) {
  const { values, setFieldValue } = useFormikContext<FollowUpFormValues>();
  return (
    <section className={cardClassName} aria-labelledby="follow-up-cutoffs-title">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 id="follow-up-cutoffs-title" className="font-sans text-sm font-bold text-ink">
          Momento evaluativo · modelo configurado por IES
        </h3>
        {progress !== null && (
          <span className="text-xs font-bold text-secondary">{formatGrade(progress, 0)}% del semestre</span>
        )}
      </div>
      <div
        role="radiogroup"
        aria-labelledby="follow-up-cutoffs-title"
        className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2"
      >
        {model.components.map((component) => {
          const selected = values.cutoffPosition === String(component.position);
          const details = [
            component.weightPct !== null ? `${formatGrade(component.weightPct, 0)}%` : null,
            component.position === currentPosition ? "actual" : null,
            currentPosition !== null && component.position > currentPosition ? "pendiente" : null,
            !component.required ? "opcional" : null,
          ].filter(Boolean);
          return (
            <button
              key={component.position}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setFieldValue("cutoffPosition", String(component.position))}
              title={component.name}
              className={momentClassName(selected)}
            >
              <span className="block text-[13px] font-bold text-ink">{componentLabel(model, component)}</span>
              <span className="block text-[11px] text-muted">{details.join(" · ") || " "}</span>
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={values.cutoffPosition === FINAL_MOMENT}
          onClick={() => setFieldValue("cutoffPosition", FINAL_MOMENT)}
          className={momentClassName(values.cutoffPosition === FINAL_MOMENT)}
        >
          <span className="block text-[13px] font-bold text-ink">Nota final</span>
          <span className="block text-[11px] text-muted">Cierre de periodo</span>
        </button>
      </div>
      <FieldError name="cutoffPosition" id="follow-up-cutoff" />
    </section>
  );
}

interface IndicatorSectionProps {
  title: string;
  group: "wellbeing" | "lifeProject";
  indicators: readonly IndicatorDefinition[];
}

/** Rating + observation per indicator (Bienestar, Proyecto de vida). */
export function IndicatorSection({ title, group, indicators }: IndicatorSectionProps) {
  const a11y = useFieldA11y();
  return (
    <section className={cardClassName} aria-labelledby={`follow-up-${group}-title`}>
      <h3 id={`follow-up-${group}-title`} className="text-lg text-ink">{title}</h3>
      <p className="mb-3 text-[11px] text-muted">Registre únicamente indicadores observados. «Sin información» no afecta el cálculo.</p>
      <div className="flex flex-col gap-4">
        {indicators.map((indicator) => {
          const base = `${group}.${indicator.key}`;
          const id = `follow-up-${group}-${indicator.key}`;
          return (
            <div key={indicator.key} className="grid gap-3 md:grid-cols-[1fr_180px_1.3fr] md:items-start">
              <div>
                <p className="text-[13px] font-bold text-ink">{indicator.title}</p>
                <p className="text-[11px] text-muted">{indicator.hint}</p>
              </div>
              <div>
                <label htmlFor={`${id}-rating`} className="mb-1.5 block text-xs text-muted">
                  Valoración <span aria-hidden="true">*</span>
                </label>
                <Field as="select" name={`${base}.rating`} className={inputClassName} {...a11y(`${base}.rating`, `${id}-rating`)}>
                  <option value="">Selecciona…</option>
                  {RATING_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </Field>
                <FieldError name={`${base}.rating`} id={`${id}-rating`} />
              </div>
              <div>
                <label htmlFor={`${id}-observation`} className={labelClassName}>Observación</label>
                <Field
                  name={`${base}.observation`}
                  placeholder="Describe lo observado..."
                  className={inputClassName}
                  {...a11y(`${base}.observation`, `${id}-observation`)}
                />
                <FieldError name={`${base}.observation`} id={`${id}-observation`} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Dimension risk + recommendations, under the life-project indicators. */
export function DimensionFooter({ level }: { level: RiskLevel }) {
  const a11y = useFieldA11y();
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
      <div className={cardClassName}>
        <p className="mb-1.5 text-[11px] text-muted">Riesgo de la dimensión</p>
        <RiskBadge level={level} />
      </div>
      <div className={cardClassName}>
        <label htmlFor="follow-up-recommendations" className={labelClassName}>Recomendaciones / próximos pasos</label>
        <Field
          name="recommendations"
          placeholder="Describe la acción de seguimiento sugerida..."
          className={inputClassName}
          {...a11y("recommendations", "follow-up-recommendations")}
        />
        <FieldError name="recommendations" id="follow-up-recommendations" />
      </div>
    </div>
  );
}

interface SummaryCardProps {
  label: string;
  value: string;
  level: RiskLevel;
}

export function SummaryCard({ label, value, level }: SummaryCardProps) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mb-2 font-display text-lg font-bold text-ink">{value}</p>
      <RiskBadge level={level} />
    </div>
  );
}

export function indicatorList(group: Record<string, IndicatorValues>): IndicatorValues[] {
  return Object.values(group);
}
