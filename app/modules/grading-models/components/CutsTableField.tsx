import { ErrorMessage, Field, FieldArray, useFormikContext } from "formik";
import { Plus, Trash2 } from "lucide-react";
import type {
  GradingModelComponent,
  GradingModelVersionFormValues,
} from "../types/gradingModel.types";

interface CutsTableFieldProps {
  disabled?: boolean;
}

const CELL_INPUT_CLASS =
  "w-full rounded-control border border-line bg-canvas px-3 py-1.5 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none disabled:opacity-60";

export function CutsTableField({ disabled = false }: CutsTableFieldProps) {
  const { values, errors, setFieldValue } =
    useFormikContext<GradingModelVersionFormValues>();

  const components = values.components;
  const totalWeight = components.reduce(
    (sum, item) => sum + (Number(item.weightPct) || 0),
    0,
  );
  const isWeighted = values.gradeType === "WEIGHTED";
  const isWeightValid = Math.abs(totalWeight - 100) < 0.01;
  const arrayError =
    typeof errors.components === "string" ? errors.components : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-ink">Paso 4 · Cortes</h3>
          <p className="text-xs text-muted">
            Define los cortes o componentes evaluativos que reportará la IES.
          </p>
        </div>

        <div className="flex items-center gap-2">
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
            {isWeighted && (isWeightValid ? " (OK)" : " / 100%")}
          </span>
        </div>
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
              name: `Corte ${nextPosition}`,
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
                      <th className="w-32 px-4 py-3">Peso %</th>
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
                            placeholder={`Ej. Corte ${index + 1}`}
                            className={CELL_INPUT_CLASS}
                          />
                          <ErrorMessage
                            name={`components.${index}.name`}
                            component="p"
                            className="mt-1 text-xs text-danger-ink"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Field
                            name={`components.${index}.weightPct`}
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            disabled={disabled}
                            className={CELL_INPUT_CLASS}
                          />
                          <ErrorMessage
                            name={`components.${index}.weightPct`}
                            component="p"
                            className="mt-1 text-xs text-danger-ink"
                          />
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Field
                            name={`components.${index}.required`}
                            type="checkbox"
                            disabled={disabled}
                            aria-label={`Corte ${index + 1} obligatorio`}
                            className="h-4 w-4 accent-secondary"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={disabled || components.length <= 1}
                            onClick={() => handleRemove(index)}
                            title="Eliminar corte"
                            aria-label={`Eliminar corte ${index + 1}`}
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
                  disabled={disabled}
                  onClick={handleAdd}
                  className="inline-flex items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-primary-soft disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Agregar corte
                </button>

                <div className="flex flex-wrap items-center gap-3">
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
                </div>
              </div>
            </div>
          );
        }}
      </FieldArray>
    </div>
  );
}
