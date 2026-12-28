import { codeFromName } from "../utils/catalog";
import { useState, type Ref } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { Button, SegmentedControl } from "~/shared/ui/primitives";
import { duration, easeOut } from "~/shared/motion";
import {
  componentLimits, MAX_RULES_PER_TYPE, parseNumber, rowKey, SCALE_MAX, usesWeights,
  type ModelFormValues, type PromotionRow, type RiskRow,
} from "../schemas/modelForm";
import {
  AVERAGE_TYPES, ENGLISH_MODES, GRADE_TYPES, MISSING_CUTOFF_POLICIES, OPERATORS, PERIODICITIES,
  RISK_DIMENSIONS, RISK_LEVELS, type ModelType,
} from "../types/grading.types";
import {
  AVERAGE_TYPE_LABEL, DIMENSION_LABEL, ENGLISH_MODE_LABEL, GRADE_TYPE_HINT, GRADE_TYPE_LABEL, INDICATORS,
  MISSING_POLICY_LABEL, MODEL_TYPE_LABEL, OPERATOR_LABEL, PERIODICITY_LABEL, RISK_LEVEL_LABEL, SINGLE_MODE_LABEL,
} from "../utils/labels";
import { Block, Field, NumberInput, Select, Toggle } from "./fields";
import { WeightBar } from "./WeightBar";

export interface StepProps {
  values: ModelFormValues;
  update: (patch: Partial<ModelFormValues> | ((values: ModelFormValues) => Partial<ModelFormValues>)) => void;
  errorOf: (path: string) => string | undefined;
  touch: (path: string) => void;
}

const reveal = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: duration.standard, ease: easeOut },
} as const;

/** Keeps the component list valid for the chosen type (DIRECT uses one note, AVERAGE at least two). */
export function normalizeComponents(values: ModelFormValues, patch: Partial<ModelFormValues>): Partial<ModelFormValues> {
  const next = { ...values, ...patch };
  const limits = componentLimits(next);
  let components = next.components;
  if (components.length > limits.max) components = components.slice(0, limits.max);
  while (components.length < limits.min) {
    components = [...components, { key: rowKey(), name: `Nota ${components.length + 1}`, weightPct: "", required: true }];
  }
  return { ...patch, components };
}

export function ParametersStep({ values, update, errorOf, touch, lockedIdentity }: StepProps & { lockedIdentity?: boolean }) {
  return (
    <div className="grid gap-8">
      <Block title="Identificación" description={lockedIdentity ? "El código, el nombre y el tipo no cambian después de crear el modelo." : "El código es único y no distingue mayúsculas."}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Código" error={errorOf("code")} hint="Se genera automáticamente a partir del nombre.">
            {({ id, describedBy, invalid }) => (
              <input id={id} className="input" value={values.code} maxLength={50} disabled
                aria-describedby={describedBy} aria-invalid={invalid || undefined} autoCapitalize="characters" spellCheck={false}
                readOnly />
            )}
          </Field>
          <Field label="Nombre" error={errorOf("name")}>
            {({ id, describedBy, invalid }) => (
              <input id={id} className="input" value={values.name} maxLength={200} disabled={lockedIdentity}
                aria-describedby={describedBy} aria-invalid={invalid || undefined}
                onChange={(event) => update({ name: event.target.value, code: codeFromName(event.target.value) })} onBlur={() => touch("name")} />
            )}
          </Field>
        </div>
        <div className="grid gap-2">
          <span className="field-label">Tipo de modelo</span>
          {lockedIdentity ? <p className="text-[16px] text-ink">{MODEL_TYPE_LABEL[values.modelType]}</p> : (
            <SegmentedControl<ModelType> label="Tipo de modelo" value={values.modelType}
              options={[{ value: "CUTOFFS", label: MODEL_TYPE_LABEL.CUTOFFS }, { value: "SINGLE_GRADE", label: MODEL_TYPE_LABEL.SINGLE_GRADE }]}
              onChange={(modelType) => update((current) => normalizeComponents(current, { modelType }))} />
          )}
          <p className="field-hint mt-0">
            {values.modelType === "CUTOFFS" ? "La IES reporta de 1 a 6 cortes por periodo." : "La IES reporta una nota definitiva o un promedio de 2 a 5 notas."}
          </p>
        </div>
      </Block>

      <Block title="Escala de calificación" description="El sistema calcula en esta escala y además en una nota normalizada de 0 a 100.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Mínimo" error={errorOf("scaleMin")}>
            {({ id, describedBy, invalid }) => (
              <NumberInput id={id} value={values.scaleMin} readOnly invalid={invalid} aria-describedby={describedBy} />
            )}
          </Field>
          <Field label="Máximo" error={errorOf("scaleMax")} hint={`Mayor que 0 y hasta ${SCALE_MAX}.`}>
            {({ id, describedBy, invalid }) => (
              <NumberInput id={id} value={values.scaleMax} invalid={invalid} aria-describedby={describedBy}
                onChange={(event) => update({ scaleMax: event.target.value })} onBlur={() => touch("scaleMax")} />
            )}
          </Field>
          <Field label="Decimales">
            {({ id, describedBy }) => (
              <Select id={id} aria-describedby={describedBy} value={values.decimals}
                onChange={(event) => update({ decimals: Number(event.target.value) })}>
                <option value={0}>Sin decimales</option>
                <option value={1}>1 decimal</option>
                <option value={2}>2 decimales</option>
              </Select>
            )}
          </Field>
          <Field label="Periodicidad">
            {({ id }) => (
              <Select id={id} value={values.periodicity}
                onChange={(event) => update({ periodicity: event.target.value as ModelFormValues["periodicity"] })}>
                {PERIODICITIES.map((value) => <option key={value} value={value}>{PERIODICITY_LABEL[value]}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <div className="grid gap-4">
          <Field label="Nota mínima aprobatoria" error={errorOf("passingGrade")} hint="Una nota estimada inferior marca riesgo académico.">
            {({ id, describedBy, invalid }) => (
              <NumberInput id={id} value={values.passingGrade} invalid={invalid} aria-describedby={describedBy}
                onChange={(event) => update({ passingGrade: event.target.value })} onBlur={() => touch("passingGrade")} />
            )}
          </Field>
        </div>
      </Block>
    </div>
  );
}

export function GradesStep({ values, update, errorOf, touch, trackingRef }: StepProps & { trackingRef?: Ref<HTMLHeadingElement> }) {
  const weighted = usesWeights(values);
  const limits = componentLimits(values);
  const cutoffs = values.modelType === "CUTOFFS";
  const noun = cutoffs ? "corte" : "nota";

  const setRow = (index: number, patch: Partial<ModelFormValues["components"][number]>) =>
    update((current) => ({ components: current.components.map((row, i) => (i === index ? { ...row, ...patch } : row)) }));

  return (
    <div className="grid gap-8">
      <Block title="Cálculo de la nota">
        {cutoffs ? (
          <div className="grid gap-4">
            <SegmentedControl label="Tipo de nota por corte" value={values.gradeType}
              options={GRADE_TYPES.map((value) => ({ value, label: GRADE_TYPE_LABEL[value] }))}
              onChange={(gradeType) => update({ gradeType })} />
            <p className="text-[14px] text-muted">{GRADE_TYPE_HINT[values.gradeType]}</p>
            <AnimatePresence initial={false}>
              {values.gradeType === "PROGRESS" && (
                <motion.div key="progress" {...reveal}>
                  <Toggle checked={values.projectProgress} onChange={(projectProgress) => update({ projectProgress })}
                    label="Proyectar la nota sobre el total"
                    description="Nota estimada = nota acumulada ÷ (% de avance ÷ 100). Si se desactiva, solo se informa." />
                </motion.div>
              )}
            </AnimatePresence>
            <Field label="Cortes sin nota" hint="Cómo se tratan en la nota estimada mientras faltan cortes.">
              {({ id, describedBy }) => (
                <Select id={id} aria-describedby={describedBy} value={values.missingCutoffPolicy}
                  onChange={(event) => update({ missingCutoffPolicy: event.target.value as ModelFormValues["missingCutoffPolicy"] })}>
                  {MISSING_CUTOFF_POLICIES.map((value) => <option key={value} value={value}>{MISSING_POLICY_LABEL[value]}</option>)}
                </Select>
              )}
            </Field>
          </div>
        ) : (
          <div className="grid gap-4">
            <SegmentedControl label="Forma de la nota" value={values.singleMode}
              options={[{ value: "DIRECT" as const, label: SINGLE_MODE_LABEL.DIRECT }, { value: "AVERAGE" as const, label: SINGLE_MODE_LABEL.AVERAGE }]}
              onChange={(singleMode) => update((current) => normalizeComponents(current, { singleMode }))} />
            <AnimatePresence initial={false}>
              {values.singleMode === "AVERAGE" && (
                <motion.div key="avg" {...reveal}>
                  <SegmentedControl label="Tipo de promedio" value={values.averageType}
                    options={AVERAGE_TYPES.map((value) => ({ value, label: AVERAGE_TYPE_LABEL[value] }))}
                    onChange={(averageType) => update({ averageType })} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </Block>

      <Block title={cutoffs ? "Cortes" : "Notas"}
        description={weighted ? "Asigna el peso de cada uno; para publicar deben sumar exactamente 100 %." : `Entre ${limits.min} y ${limits.max}.`}
        action={limits.max > 1 ? (
          <Button variant="secondary" disabled={values.components.length >= limits.max}
            onClick={() => update((current) => ({
              components: [...current.components, { key: rowKey(), name: `${cutoffs ? "Corte" : "Nota"} ${current.components.length + 1}`, weightPct: "", required: true }],
            }))}>
            <Plus size={18} aria-hidden />Agregar {noun}
          </Button>
        ) : undefined}>
        {errorOf("components") && <p className="field-error mt-0" role="alert">{errorOf("components")}</p>}
        <ol className="list-group">
          <AnimatePresence initial={false}>
            {values.components.map((row, index) => (
              <motion.li key={row.key} layout="position" {...reveal}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 py-4 ${weighted ? "sm:grid-cols-[minmax(0,1fr)_120px_auto_auto]" : "sm:grid-cols-[minmax(0,1fr)_auto_auto]"}`}>
                <Field label={`${cutoffs ? "Corte" : "Nota"} ${index + 1}`} error={errorOf(`components.${index}.name`)}>
                  {({ id, describedBy, invalid }) => (
                    <input id={id} className="input" value={row.name} maxLength={100}
                      aria-describedby={describedBy} aria-invalid={invalid || undefined}
                      onChange={(event) => setRow(index, { name: event.target.value })} onBlur={() => touch(`components.${index}.name`)} />
                  )}
                </Field>
                <button type="button" aria-label={`Quitar ${row.name || `${noun} ${index + 1}`}`}
                  disabled={values.components.length <= limits.min}
                  onClick={() => update((current) => ({ components: current.components.filter((item) => item.key !== row.key) }))}
                  className="mt-7 grid size-11 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30 sm:order-last">
                  <Trash2 size={18} aria-hidden />
                </button>
                {weighted && (
                  <Field label="Peso" error={errorOf(`components.${index}.weightPct`)} className="col-span-1">
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} suffix="%" value={row.weightPct} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => setRow(index, { weightPct: event.target.value })}
                        onBlur={() => touch(`components.${index}.weightPct`)} />
                    )}
                  </Field>
                )}
                <label className="flex min-h-11 items-center gap-2 text-[15px] text-ink sm:mt-7">
                  <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={row.required}
                    onChange={(event) => setRow(index, { required: event.target.checked })} />
                  Obligatorio
                </label>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
        {weighted && (
          <WeightBar items={values.components.map((row) => {
            const weight = parseNumber(row.weightPct);
            return { key: row.key, name: row.name, weight: weight !== null && Number.isFinite(weight) ? weight : 0 };
          })} />
        )}
      </Block>

      <Block headingRef={trackingRef} title="Seguimiento adicional" description="Activa solo lo que la IES reporta; cada opción pide su propio dato en la ficha.">
        <div className="list-group px-4">
          <div className="py-2">
            <Toggle checked={values.tracksAttendance} onChange={(tracksAttendance) => update({ tracksAttendance })}
              label="Asistencia" description="Porcentaje de asistencia a clases." />
            <AnimatePresence initial={false}>
              {values.tracksAttendance && (
                <motion.div key="att" {...reveal} className="pt-2 pb-2">
                  <Field label="Asistencia mínima" error={errorOf("minAttendancePct")}>
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} suffix="%" value={values.minAttendancePct} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => update({ minAttendancePct: event.target.value })} onBlur={() => touch("minAttendancePct")} />
                    )}
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="grid gap-3 py-3">
            <Field label="Módulo de inglés">
              {({ id }) => (
                <Select id={id} value={values.englishMode}
                  onChange={(event) => update({ englishMode: event.target.value as ModelFormValues["englishMode"] })}>
                  {ENGLISH_MODES.map((value) => <option key={value} value={value}>{ENGLISH_MODE_LABEL[value]}</option>)}
                </Select>
              )}
            </Field>
            <AnimatePresence initial={false}>
              {values.englishMode !== "NOT_APPLICABLE" && (
                <motion.div key="eng" {...reveal}>
                  <Field label="Nota aprobatoria de inglés" error={errorOf("englishPassingGrade")} hint="Dentro de la escala del modelo.">
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} value={values.englishPassingGrade} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => update({ englishPassingGrade: event.target.value })} onBlur={() => touch("englishPassingGrade")} />
                    )}
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="py-2">
            <Toggle checked={values.tracksMerits} onChange={(tracksMerits) => update({ tracksMerits })}
              label="Méritos académicos" description="Se registra si el estudiante obtuvo méritos en el periodo." />
          </div>
          <div className="py-2">
            <Toggle checked={values.tracksFailedSubjects} onChange={(tracksFailedSubjects) => update({ tracksFailedSubjects })}
              label="Asignaturas perdidas" description="Cuenta las asignaturas reprobadas del periodo." />
            <AnimatePresence initial={false}>
              {values.tracksFailedSubjects && (
                <motion.div key="failed" {...reveal} className="pt-2 pb-2">
                  <Field label="Máximo permitido" error={errorOf("maxFailedSubjects")}>
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} inputMode="numeric" value={values.maxFailedSubjects} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => update({ maxFailedSubjects: event.target.value })} onBlur={() => touch("maxFailedSubjects")} />
                    )}
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </Block>
    </div>
  );
}

const CUSTOM = "__custom";

/** Known indicator from the list, or a free key typed by the user. */
function IndicatorPicker({ value, onChange, onBlur, error, label }: {
  value: string; onChange: (value: string) => void; onBlur: () => void; error?: string; label: string;
}) {
  const known = INDICATORS.some((item) => item.key === value);
  const [custom, setCustom] = useState(!known && value !== "");
  return (
    <Field label={label} error={error}>
      {({ id, describedBy, invalid }) => (
        <div className="grid gap-2">
          <Select id={id} aria-describedby={describedBy} invalid={invalid && !custom}
            value={custom ? CUSTOM : value}
            onChange={(event) => {
              if (event.target.value === CUSTOM) { setCustom(true); onChange(""); }
              else { setCustom(false); onChange(event.target.value); }
            }}
            onBlur={onBlur}>
            <option value="" disabled>Elige un indicador</option>
            {INDICATORS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            <option value={CUSTOM}>Otro indicador…</option>
          </Select>
          {custom && (
            <input className="input" aria-label="Clave del indicador" placeholder="Clave del indicador" maxLength={100}
              aria-invalid={invalid || undefined} value={value} spellCheck={false}
              onChange={(event) => onChange(event.target.value)} onBlur={onBlur} />
          )}
        </div>
      )}
    </Field>
  );
}

export function RulesStep({ values, update, errorOf, touch }: StepProps) {
  const setPromotion = (index: number, patch: Partial<PromotionRow>) =>
    update((current) => ({ promotionRules: current.promotionRules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)) }));
  const setRisk = (index: number, patch: Partial<RiskRow>) =>
    update((current) => ({ riskRules: current.riskRules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)) }));

  /** Rules derived from the parameters already entered in this model (no invented values). */
  const suggestedPromotion = (): PromotionRow[] => {
    const rules: PromotionRow[] = [];
    if (values.passingGrade.trim()) rules.push({ key: rowKey(), indicator: "finalGrade", operator: ">=", value: values.passingGrade, blocking: true });
    if (values.tracksFailedSubjects && values.maxFailedSubjects.trim()) rules.push({ key: rowKey(), indicator: "failedSubjects", operator: "<=", value: values.maxFailedSubjects, blocking: true });
    if (values.tracksAttendance && values.minAttendancePct.trim()) rules.push({ key: rowKey(), indicator: "attendancePct", operator: ">=", value: values.minAttendancePct, blocking: true });
    if (values.englishMode !== "NOT_APPLICABLE" && values.englishPassingGrade.trim()) rules.push({ key: rowKey(), indicator: "englishGrade", operator: ">=", value: values.englishPassingGrade, blocking: false });
    return rules;
  };
  const suggestions = suggestedPromotion();

  return (
    <div className="grid gap-8">
      <Block title={`Reglas de promoción (máximo ${MAX_RULES_PER_TYPE})`}
        description="Condiciones para pasar al siguiente semestre. Una regla bloqueante que no se cumple impide la promoción; una informativa pide decisión del operador."
        action={(
          <Button variant="secondary" disabled={values.promotionRules.length >= MAX_RULES_PER_TYPE}
            onClick={() => update((current) => ({ promotionRules: [...current.promotionRules, { key: rowKey(), indicator: "", operator: ">=", value: "", blocking: true }] }))}>
            <Plus size={18} aria-hidden />Agregar regla
          </Button>
        )}>
        {errorOf("promotionRules") && <p role="alert" className="field-error">{errorOf("promotionRules")}</p>}
        {values.promotionRules.length === 0 ? (
          <div className="rounded-[18px] bg-surface-2 px-4 py-5 text-[15px] text-muted">
            <p>Aún no hay reglas de promoción.</p>
            {suggestions.length > 0 && (
              <Button variant="ghost" className="mt-2 -ml-3" onClick={() => update({ promotionRules: suggestions.slice(0, MAX_RULES_PER_TYPE) })}>
                <Sparkles size={18} aria-hidden />Partir de los parámetros del modelo ({suggestions.length})
              </Button>
            )}
          </div>
        ) : (
          <ul className="list-group">
            <AnimatePresence initial={false}>
              {values.promotionRules.map((rule, index) => (
                <motion.li key={rule.key} layout="position" {...reveal} className="grid gap-3 px-4 py-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_120px_auto] lg:items-start">
                  <IndicatorPicker label="Indicador" value={rule.indicator} error={errorOf(`promotionRules.${index}.indicator`)}
                    onChange={(indicator) => setPromotion(index, { indicator })} onBlur={() => touch(`promotionRules.${index}.indicator`)} />
                  <Field label="Condición">
                    {({ id }) => (
                      <Select id={id} value={rule.operator} onChange={(event) => setPromotion(index, { operator: event.target.value as PromotionRow["operator"] })}>
                        {OPERATORS.map((op) => <option key={op} value={op}>{OPERATOR_LABEL[op]}</option>)}
                      </Select>
                    )}
                  </Field>
                  <Field label="Valor" error={errorOf(`promotionRules.${index}.value`)}>
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} value={rule.value} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => setPromotion(index, { value: event.target.value })} onBlur={() => touch(`promotionRules.${index}.value`)} />
                    )}
                  </Field>
                  <div className="flex items-center justify-between gap-3 sm:justify-end lg:mt-7">
                    <label className="flex min-h-11 items-center gap-2 text-[15px] text-ink">
                      <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={rule.blocking}
                        onChange={(event) => setPromotion(index, { blocking: event.target.checked })} />
                      Bloqueante
                    </label>
                    <button type="button" aria-label={`Quitar regla de promoción ${index + 1}`}
                      onClick={() => update((current) => ({ promotionRules: current.promotionRules.filter((item) => item.key !== rule.key) }))}
                      className="grid size-11 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger">
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Block>

      <Block title={`Reglas de riesgo de esta versión (máximo ${MAX_RULES_PER_TYPE})`}
        description="Umbrales por indicador que llevan al semáforo. Cuando varias reglas de una dimensión se cumplen, gana el nivel más alto."
        action={(
          <Button variant="secondary" disabled={values.riskRules.length >= MAX_RULES_PER_TYPE}
            onClick={() => update((current) => ({
              riskRules: [...current.riskRules, { key: rowKey(), dimension: "ACADEMIC", indicator: "", operator: "<", value: "", level: "HIGH", weight: "" }],
            }))}>
            <Plus size={18} aria-hidden />Agregar regla
          </Button>
        )}>
        {errorOf("riskRules") && <p role="alert" className="field-error">{errorOf("riskRules")}</p>}
        {values.riskRules.length === 0 ? (
          <div className="rounded-[18px] bg-surface-2 px-4 py-5 text-[15px] text-muted">
            <p>Aún no hay reglas de riesgo. Se marca riesgo cuando la nota es inferior a la aprobatoria.</p>
            {values.passingGrade.trim() && (
              <Button variant="ghost" className="mt-2 -ml-3"
                onClick={() => update({ riskRules: [{ key: rowKey(), dimension: "ACADEMIC", indicator: "estimatedGrade", operator: "<", value: values.passingGrade, level: "HIGH", weight: "" }] })}>
                <Sparkles size={18} aria-hidden />Usar la nota mínima aprobatoria
              </Button>
            )}
          </div>
        ) : (
          <ul className="list-group">
            <AnimatePresence initial={false}>
              {values.riskRules.map((rule, index) => (
                <motion.li key={rule.key} layout="position" {...reveal} className="grid gap-3 px-4 py-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_100px_minmax(0,1fr)_96px_auto] xl:items-start">
                  <Field label="Dimensión">
                    {({ id }) => (
                      <Select id={id} value={rule.dimension} onChange={(event) => setRisk(index, { dimension: event.target.value as RiskRow["dimension"] })}>
                        {RISK_DIMENSIONS.map((value) => <option key={value} value={value}>{DIMENSION_LABEL[value]}</option>)}
                      </Select>
                    )}
                  </Field>
                  <IndicatorPicker label="Indicador" value={rule.indicator} error={errorOf(`riskRules.${index}.indicator`)}
                    onChange={(indicator) => setRisk(index, { indicator })} onBlur={() => touch(`riskRules.${index}.indicator`)} />
                  <Field label="Condición">
                    {({ id }) => (
                      <Select id={id} value={rule.operator} onChange={(event) => setRisk(index, { operator: event.target.value as RiskRow["operator"] })}>
                        {OPERATORS.map((op) => <option key={op} value={op}>{OPERATOR_LABEL[op]}</option>)}
                      </Select>
                    )}
                  </Field>
                  <Field label="Valor" error={errorOf(`riskRules.${index}.value`)}>
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} value={rule.value} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => setRisk(index, { value: event.target.value })} onBlur={() => touch(`riskRules.${index}.value`)} />
                    )}
                  </Field>
                  <Field label="Nivel">
                    {({ id }) => (
                      <Select id={id} value={rule.level} onChange={(event) => setRisk(index, { level: event.target.value as RiskRow["level"] })}>
                        {RISK_LEVELS.map((value) => <option key={value} value={value}>{RISK_LEVEL_LABEL[value]}</option>)}
                      </Select>
                    )}
                  </Field>
                  <Field label="Peso" error={errorOf(`riskRules.${index}.weight`)}>
                    {({ id, describedBy, invalid }) => (
                      <NumberInput id={id} suffix="%" placeholder="—" value={rule.weight} invalid={invalid} aria-describedby={describedBy}
                        onChange={(event) => setRisk(index, { weight: event.target.value })} onBlur={() => touch(`riskRules.${index}.weight`)} />
                    )}
                  </Field>
                  <button type="button" aria-label={`Quitar regla de riesgo ${index + 1}`}
                    onClick={() => update((current) => ({ riskRules: current.riskRules.filter((item) => item.key !== rule.key) }))}
                    className="grid size-11 place-items-center justify-self-end rounded-full text-muted hover:bg-danger-soft hover:text-danger sm:col-span-2 md:col-span-3 xl:col-span-1 xl:mt-7">
                    <Trash2 size={18} aria-hidden />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Block>
    </div>
  );
}
