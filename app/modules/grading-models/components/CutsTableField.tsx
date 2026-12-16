import { ErrorMessage, Field, FieldArray, useFormikContext } from "formik";
import { Plus, Trash2 } from "lucide-react";
import type {
  GradingModelComponent,
  GradingModelVersionFormValues,
} from "../types/gradingModel.types";
import { positiveNumericInputProps } from "~/shared/utils/numericInput";

interface CutsTableFieldProps {
  disabled?: boolean;
  /** Section title, e.g. "Paso 4 · Cortes". */
  title: string;
  description: string;
  /** Singular name of a row: "Corte" or "Nota". */
  itemLabel: string;
  /** Whether rows carry a weight that must add up to 100 %. */
  weighted: boolean;
  minItems: number;
  maxItems: number;
  /** The missing-cutoff policy applies to cutoffs only. */
  showMissingPolicy: boolean;
}

const CELL_INPUT_CLASS =
  "w-full rounded-control border border-line bg-canvas px-3 py-1.5 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none disabled:opacity-60";

export function CutsTableField({
  disabled = false,
  title,
  description,
  itemLabel,
  weighted: isWeighted,
  minItems,
  maxItems,
  showMissingPolicy,
}: CutsTableFieldProps) {
  const item = itemLabel.toLowerCase();
  const { values, errors, setFieldValue } =
    useFormikContext<GradingModelVersionFormValues>();

  const components = values.components;
  const totalWeight = components.reduce(
    (sum, item) => sum + (Number(item.weightPct) || 0),
    0,
  );
  const isWeightValid = Math.abs(totalWeight - 100) < 0.01;
  const arrayError =
    typeof errors.components === "string" ? errors.components : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-ink">{title}</h3>
          <p className="text-xs text-muted">{description}</p>
        </div>

        {isWeighted && <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
              !isWeighted
                ? "border-line bg-primary-soft text-ink"
                : isWeightValid
                  ? "border-secondary/20 bg-secondary-soft text-success-ink"
                  : "border-risk-high/30 bg-risk-high/10 text-danger-ink"
            }`}
          >
            Total pesos: {Number(totalWeight.toFixed(2))}%
            {isWeightValid ? " (OK)" : " / 100%"}
          </span>
        </div>}
      </div>

      <FieldArray name="components">
        {({ push }) => {
          const handleRemove = (indexToRemove: number) => {
            const next = components
              .filter((_, idx) => idx !== indexToRemove)
              .map((item, idx) => ({ ...item, position: idx + 1 }));
            setFieldValue("components", next);
          };

          const handleAdd = () => {
            const nextPosition = components.length + 1;
            const newCut: GradingModelComponent = {
              position: nextPosition,
              name: `${itemLabel} ${nextPosition}`,
              weightPct: 0,
              required: true,
            };
            push(newCut);
          };

          return (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-panel border border-line bg-surface">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-primary-soft/50 text-xs font-semibold uppercase tracking-wider text-muted">
                      <th className="w-12 px-4 py-3">#</th>
                      <th className="px-4 py-3">Nombre</th>
                      {isWeighted && <th className="w-32 px-4 py-3">Peso %</th>}
                      <th className="w-24 px-4 py-3 text-center">Oblig.</th>
                      <th className="w-20 px-4 py-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {components.map((component, index) => (
                      <tr key={component.id ?? `cut-${index}`}>
                        <td className="px-4 py-3 font-medium text-muted">
                          {index + 1}
                        </td>
                        <td className="px-4 py-3">
                          <Field
                            name={`components.${index}.name`}
                            type="text"
                            disabled={disabled}
                            aria-label={`Nombre del ${item} ${index + 1}`}
                            placeholder={`Ej. ${itemLabel} ${index + 1}`}
                            className={CELL_INPUT_CLASS}
                          />
                          <ErrorMessage
                            name={`components.${index}.name`}
                            component="p"
                            className="mt-1 text-xs text-danger-ink"
                          />
                        </td>
                        {isWeighted && <td className="px-4 py-3">
                          <Field
                            aria-label={`Peso del ${item} ${index + 1}`}
                            name={`components.${index}.weightPct`}
                            type="number"
                            min={0.01}
                            max={100}
                            step="0.01"
                            {...positiveNumericInputProps()}
                            disabled={disabled}
                            className={CELL_INPUT_CLASS}
                          />
                          <ErrorMessage
                            name={`components.${index}.weightPct`}
                            component="p"
                            className="mt-1 text-xs text-danger-ink"
                          />
                        </td>}
                        <td className="px-4 py-3 text-center">
                          <Field
                            name={`components.${index}.required`}
                            type="checkbox"
                            disabled={disabled}
                            aria-label={`${itemLabel} ${index + 1} obligatorio`}
                            className="h-4 w-4 accent-secondary"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={disabled || components.length <= minItems}
                            onClick={() => handleRemove(index)}
                            title={`Eliminar ${item}`}
                            aria-label={`Eliminar ${item} ${index + 1}`}
                            className="inline-flex items-center justify-center rounded-control border border-line p-1.5 text-muted transition-colors hover:border-risk-high/40 hover:bg-risk-high/10 hover:text-danger-ink disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {arrayError && (
                <p className="text-xs font-medium text-danger-ink">
                  {arrayError}
                </p>
              )}

              <div className="flex flex-col justify-between gap-4 rounded-control border border-line bg-primary-soft/20 p-4 sm:flex-row sm:items-center">
                <button
                  type="button"
                  disabled={disabled || components.length >= maxItems}
                  onClick={handleAdd}
                  className="inline-flex items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-primary-soft disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Agregar {item}
                </button>

                {showMissingPolicy && <div className="flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="missingCutoffPolicy"
                    className="text-xs font-medium text-ink"
                  >
                    Si falta un corte:
                  </label>
                  <Field
                    as="select"
                    id="missingCutoffPolicy"
                    name="missingCutoffPolicy"
                    disabled={disabled}
                    className="rounded-control border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink focus:border-secondary focus:outline-none disabled:opacity-60"
                  >
                    <option value="EXCLUDE">Se excluye (EXCLUDE)</option>
                    <option value="ZERO">Cuenta como 0 (ZERO)</option>
                  </Field>
                </div>}
              </div>
            </div>
          );
        }}
      </FieldArray>
    </div>
  );
}
