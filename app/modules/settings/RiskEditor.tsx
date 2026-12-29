import { useEffect, useState } from "react";
import { Trash2, Plus } from "lucide-react";
import { Button, ErrorState, Surface } from "~/shared/ui/primitives";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Select } from "../grading/components/fields";
import { UnsavedChangesGuard } from "../grading/components/UnsavedChangesGuard";
import { OPERATORS, RISK_DIMENSIONS } from "../grading/types/grading.types";
import { RISK_LEVEL_LABEL } from "../grading/utils/labels";
import {
  dimensions,
  editablePolicy,
  indicators,
  levels,
  modes,
  policyError,
  policySchema,
  readPolicy,
  savePolicy,
  weighted,
  type Policies,
  type Policy,
  type Rule,
} from "./policy";

type Scope = { scope: string; name: string };
export function RiskEditor({ scope, name }: Scope) {
  const [data, setData] = useState<Policies>();
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [queued, setQueued] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    readPolicy(scope, signal)
      .then((value) => {
        if (!signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!signal.aborted) setError(policyError(e));
      });
    return () => controller.abort();
  }, [scope, revision]);
  function reload() {
    setData(undefined);
    setError("");
    refresh((n) => n + 1);
  }
  return (
    <>
      {queued !== undefined && (
        <p role="status" className="rounded-xl bg-primary-soft p-4">
          Política guardada. Recálculos en cola para procesamiento en segundo plano: {queued}.
        </p>
      )}
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : data ? (
        <PolicyForm
          data={data}
          scope={scope}
          name={name}
          saved={(count) => {
            setQueued(count);
            reload();
          }}
        />
      ) : (
        <p role="status">Cargando política…</p>
      )}
    </>
  );
}
function describe(r: Rule) {
  return [
    dimensions[r.dimension],
    indicators[r.dimension][r.indicator],
    r.operator,
    r.value,
    "·",
    RISK_LEVEL_LABEL[r.level],
  ].join(" ");
}
function Reference({ title, rules, policy }: { title: string; rules: Rule[]; policy?: Policy }) {
  return (
    <details className="rounded-xl border border-line p-4">
      <summary className="cursor-pointer font-semibold">
        {title} ({rules.length})
      </summary>
      {policy && (
        <p className="mt-2">
          {modes[policy.mode]} ·{" "}
          {weighted.map((k) => dimensions[k] + " " + policy.weights[k] + " %").join(" · ")}
        </p>
      )}
      <ul className="mt-2 text-sm text-muted">
        {rules.map((r, i) => (
          <li key={i}>{describe(r)}</li>
        ))}
      </ul>
    </details>
  );
}
function Numeric({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const invalid = !Number.isFinite(value) || value < min || value > max;
  return (
    <>
      <input
        aria-label={label}
        aria-invalid={invalid}
        className="input tnum"
        type="number"
        step="any"
        min={min}
        max={max}
        required
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      {invalid && (
        <span className="field-error">
          Entre {min} y {max}
        </span>
      )}
    </>
  );
}
function PolicyForm({ data, scope, name, saved }: Scope & { data: Policies; saved: (n: number) => void }) {
  const initial = editablePolicy(data, scope);
  const [draft, setDraft] = useState(initial);
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const { weights, mode, rules } = draft;
  const total = weighted.reduce((n, k) => n + weights[k], 0);
  const validTotal = Math.abs(total - 100) < 1e-6;
  const valid = policySchema.safeParse(draft).success;
  const originalRules = new Set(initial.rules.map(describe));
  const nextRules = new Set(rules.map(describe));
  const changes = [
    ...(mode !== initial.mode ? [modes[initial.mode] + " → " + modes[mode]] : []),
    ...weighted
      .filter((k) => weights[k] !== initial.weights[k])
      .map((k) => dimensions[k] + " · " + initial.weights[k] + " → " + weights[k] + " %"),
    ...initial.rules
      .map(describe)
      .filter((s) => !nextRules.has(s))
      .map((s) => "Retirar · " + s),
    ...rules
      .map(describe)
      .filter((s) => !originalRules.has(s))
      .map((s) => "Añadir · " + s),
  ];
  const dirty = !valid || changes.length > 0;
  const update = (i: number, patch: Partial<Rule>) =>
    setDraft({ ...draft, rules: rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <>
      <UnsavedChangesGuard when={dirty} />
      <Surface className="grid min-w-0 gap-5 p-5 sm:p-6">
        <div>
          <h2 className="text-xl">
            {scope === "global"
              ? "Política global"
              : data.local
                ? "Política institucional"
                : "Política global heredada"}
          </h2>
          {scope !== "global" && (
            <p className="text-muted">
              Al guardar, {name} tendrá su propio método y ponderaciones. Las reglas globales siguen aplicando
              a los indicadores sin personalizar, salvo las reglas de la versión académica.
            </p>
          )}
        </div>
        <label>
          <span className="field-label">Método de cálculo</span>
          <Select
            value={mode}
            onChange={(e) => setDraft({ ...draft, mode: e.target.value as Policy["mode"] })}
          >
            {Object.entries(modes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </label>
        <div className="flex flex-wrap justify-between gap-2">
          <h3>Ponderaciones (%)</h3>
          <strong aria-live="polite" className={validTotal ? "text-secondary" : "text-danger"}>
            Total: {Number.isFinite(total) ? Number(total.toFixed(8)) : "—"} %
          </strong>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {weighted.map((k) => (
            <label key={k}>
              <span className="field-label">{dimensions[k]}</span>
              <Numeric
                label={dimensions[k]}
                value={weights[k]}
                min={0}
                max={100}
                onChange={(v) => setDraft({ ...draft, weights: { ...weights, [k]: v } })}
              />
            </label>
          ))}
        </div>
        {!validTotal && <p className="field-error">Las ponderaciones deben sumar 100 %.</p>}
      </Surface>
      <Surface className="grid min-w-0 gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl">
            Reglas {scope === "global" ? "globales" : "institucionales"} ({rules.length}/100)
          </h2>
          <Button
            variant="secondary"
            disabled={rules.length >= 100}
            onClick={() =>
              setDraft({
                ...draft,
                rules: [
                  ...rules,
                  { dimension: "ACADEMIC", indicator: "grade", operator: "<", value: NaN, level: "LOW" },
                ],
              })
            }
          >
            <Plus size={18} />
            Añadir regla
          </Button>
        </div>
        <p className="text-muted">
          Cada indicador personalizado sustituye todas sus bandas anteriores. La versión académica prevalece
          sobre la política global y la política institucional tiene prioridad sobre ambas.
        </p>
        <Reference title="Reglas base · solo lectura" rules={data.baseline} />
        {scope !== "global" && (
          <Reference title="Política global · solo lectura" rules={data.global.rules} policy={data.global} />
        )}
        {!rules.length ? (
          <p className="text-muted">Sin reglas personalizadas en este alcance.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm max-xl:block xl:[&_tr>:first-child]:pl-8">
              <thead className="max-xl:sr-only">
                <tr>
                  {["Dimensión", "Indicador", "Operador", "Umbral", "Nivel", "Acción"].map((h) => (
                    <th key={h} className="p-1">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="max-xl:block">
                {rules.map((r, i) => {
                  const duplicate = rules.some(
                    (other, j) =>
                      j < i &&
                      r.dimension === other.dimension &&
                      r.indicator === other.indicator &&
                      r.operator === other.operator &&
                      r.value === other.value,
                  );
                  const label = (s: string) => s + " de regla " + (i + 1);
                  return (
                    <tr
                      key={i}
                      className="border-t border-line [&>td]:p-1 max-xl:grid max-xl:grid-cols-2 max-xl:py-3 max-xl:items-end"
                    >
                      <td className="max-sm:col-span-2">
                        <span className="field-label xl:hidden" aria-hidden>
                          Dimensión
                        </span>
                        <Select
                          aria-label={label("Dimensión")}
                          value={r.dimension}
                          onChange={(e) => {
                            const dimension = e.target.value as Rule["dimension"];
                            update(i, { dimension, indicator: Object.keys(indicators[dimension])[0] });
                          }}
                        >
                          {RISK_DIMENSIONS.map((k) => (
                            <option value={k} key={k}>
                              {dimensions[k]}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="max-sm:col-span-2">
                        <span className="field-label xl:hidden" aria-hidden>
                          Indicador
                        </span>
                        <Select
                          aria-label={label("Indicador")}
                          value={r.indicator}
                          onChange={(e) => update(i, { indicator: e.target.value })}
                        >
                          {Object.entries(indicators[r.dimension]).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td>
                        <span className="field-label xl:hidden" aria-hidden>
                          Operador
                        </span>
                        <Select
                          aria-label={label("Operador")}
                          value={r.operator}
                          onChange={(e) => update(i, { operator: e.target.value as Rule["operator"] })}
                        >
                          {OPERATORS.map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </Select>
                      </td>
                      <td className="xl:w-32">
                        <span className="field-label xl:hidden" aria-hidden>
                          Umbral
                        </span>
                        <Numeric
                          label={label("Umbral")}
                          min={-99999.99}
                          max={99999.99}
                          value={r.value}
                          onChange={(value) => update(i, { value })}
                        />
                        {duplicate && (
                          <p role="alert" className="field-error">
                            Umbral duplicado
                          </p>
                        )}
                      </td>
                      <td>
                        <span className="field-label xl:hidden" aria-hidden>
                          Nivel
                        </span>
                        <Select
                          aria-label={label("Nivel")}
                          value={r.level}
                          onChange={(e) => update(i, { level: e.target.value as Rule["level"] })}
                        >
                          {levels.options.map((k) => (
                            <option key={k} value={k}>
                              {RISK_LEVEL_LABEL[k]}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td>
                        <span className="field-label xl:hidden" aria-hidden>
                          Acción
                        </span>
                        <button
                          aria-label={"Retirar regla " + (i + 1)}
                          className="grid size-11 place-items-center rounded-xl text-danger hover:bg-danger-soft"
                          onClick={() => setDraft({ ...draft, rules: rules.filter((_, j) => j !== i) })}
                        >
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end">
          <Button disabled={!dirty || !valid} onClick={() => setOpen(true)}>
            Revisar cambios
          </Button>
        </div>
      </Surface>
      <ConfirmationDialog
        open={open}
        onOpenChange={setOpen}
        title={"Guardar política · " + name}
        description="El cambio encolará recálculos de riesgo para fichas abiertas."
        confirmLabel="Guardar política"
        confirmDisabled={!reason.trim() || !valid || !dirty}
        onConfirm={async () => {
          try {
            saved(await savePolicy(scope, draft, reason));
          } catch (e) {
            throw new Error(policyError(e));
          }
        }}
      >
        <ul className="mb-4 max-h-48 overflow-auto text-sm">
          {changes.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
        <label>
          <span className="field-label">Motivo obligatorio</span>
          <textarea
            required
            className="input"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      </ConfirmationDialog>
    </>
  );
}
