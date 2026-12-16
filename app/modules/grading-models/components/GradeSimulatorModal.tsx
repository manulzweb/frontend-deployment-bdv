import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Modal } from "~/shared/components/Modal";
import type {
  AcademicOutcome,
  GradingModelVersionFormValues,
} from "../types/gradingModel.types";
import { simulateGrades, usesComponentScores } from "../utils/gradeCalculator";
import {
  positiveNumericInputProps,
  sanitizePositiveNumericText,
} from "~/shared/utils/numericInput";

interface GradeSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: GradingModelVersionFormValues;
}

const OUTCOME_BADGES: Record<
  AcademicOutcome,
  { label: string; className: string }
> = {
  PASSED: {
    label: "Aprobado (PASSED)",
    className: "border-secondary/20 bg-secondary-soft text-success-ink",
  },
  AT_RISK: {
    label: "En riesgo (AT_RISK)",
    className: "border-risk-mod/30 bg-risk-mod/10 text-warning-ink",
  },
  FAILED: {
    label: "Reprobado (FAILED)",
    className: "border-risk-high/30 bg-risk-high/10 text-danger-ink",
  },
};

function getScoreValidationError(
  raw: string | undefined,
  min: number,
  max: number,
  isProgressPct: boolean,
): string | null {
  if (!raw || raw.trim() === "") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return "Ingresa un valor numérico no negativo";
  }
  if (parsed < min || parsed > max) {
    return isProgressPct
      ? "El porcentaje debe estar entre 0 y 100"
      : `La nota debe estar entre ${min} y ${max}`;
  }
  return null;
}

export function GradeSimulatorModal({
  isOpen,
  onClose,
  config,
}: GradeSimulatorModalProps) {
  const [cutInputs, setCutInputs] = useState<Record<number, string>>({});
  const [singleInput, setSingleInput] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setCutInputs({});
    setSingleInput("");
  }, [isOpen]);

  const showWeights =
    config.modelType === "CUTOFFS"
      ? config.gradeType === "WEIGHTED"
      : config.averageType === "WEIGHTED";
  const itemLabel = config.modelType === "CUTOFFS" ? "corte" : "nota";
  const isProgressPct =
    config.modelType === "CUTOFFS" && config.gradeType === "PROGRESS";
  const inputMin = isProgressPct ? 0 : config.scaleMin;
  const inputMax = isProgressPct ? 100 : config.scaleMax;

  const singleError = getScoreValidationError(
    singleInput,
    config.scaleMin,
    config.scaleMax,
    false,
  );

  const result = useMemo(() => {
    const cutScores = config.components.map((component) => {
      const raw = cutInputs[component.position];
      const error = getScoreValidationError(raw, inputMin, inputMax, isProgressPct);
      const parsed =
        !error && raw !== undefined && raw.trim() !== "" ? Number(raw) : null;
      return {
        position: component.position,
        value: parsed !== null && Number.isFinite(parsed) ? parsed : null,
      };
    });

    const parsedSingle =
      !singleError && singleInput.trim() !== "" ? Number(singleInput) : null;
    const safeSingle =
      parsedSingle !== null && Number.isFinite(parsedSingle)
        ? parsedSingle
        : null;

    return simulateGrades(config, cutScores, safeSingle);
  }, [config, cutInputs, singleInput, singleError, inputMin, inputMax, isProgressPct]);

  const formatScore = (value: number | null) =>
    value === null ? "—" : value.toFixed(config.decimals);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Probar modelo con notas">
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2 rounded-control border border-line bg-primary-soft/30 p-3 text-xs text-muted">
          <span>
            Escala:{" "}
            <strong className="text-ink">
              {config.scaleMin} – {config.scaleMax}
            </strong>
          </span>
          <span>·</span>
          <span>
            Aprobatoria: <strong className="text-ink">{config.passingGrade}</strong>
          </span>
          <span>·</span>
          <span>
            Riesgo: <strong className="text-ink">{config.riskThreshold}</strong>
          </span>
          {config.modelType === "CUTOFFS" && (
            <>
              <span>·</span>
              <span>
                Faltante:{" "}
                <strong className="text-ink">
                  {config.missingCutoffPolicy === "EXCLUDE"
                    ? "Se excluye"
                    : "Cuenta como 0"}
                </strong>
              </span>
            </>
          )}
        </div>

        {!usesComponentScores(config) ? (
          <div>
            <label
              htmlFor="sim-single-grade"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Nota única del periodo ({config.scaleMin} – {config.scaleMax})
            </label>
            <input
              id="sim-single-grade"
              type="number"
              min={config.scaleMin}
              max={config.scaleMax}
              step="0.01"
              value={singleInput}
              {...positiveNumericInputProps()}
              onChange={(e) =>
                setSingleInput(sanitizePositiveNumericText(e.target.value))
              }
              placeholder={`Ej. ${config.passingGrade}`}
              className="w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none"
            />
            {singleError && (
              <p className="mt-1 text-xs text-danger-ink">{singleError}</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-muted">
              {isProgressPct
                ? "Ingresa el porcentaje de avance (0% – 100%) de cada corte. Déjalo vacío para simular un corte faltante."
                : `Ingresa una nota entre ${config.scaleMin} y ${config.scaleMax} por cada ${itemLabel}. Déjalo vacío para simular ${itemLabel === "corte" ? "un corte faltante" : "una nota faltante"}.`}
            </p>
            <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
              {config.components.map((component) => {
                const rawValue = cutInputs[component.position] ?? "";
                const cutError = getScoreValidationError(
                  rawValue,
                  inputMin,
                  inputMax,
                  isProgressPct,
                );
                return (
                  <div
                    key={component.id ?? `sim-${component.position}`}
                    className="rounded-control border border-line bg-canvas px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {component.position}. {component.name || "Sin nombre"}
                        </p>
                        <p className="text-xs text-muted">
                          {showWeights ? `Peso: ${component.weightPct}% · ` : ""}
                          {component.required ? "Obligatorio" : "Opcional"}
                        </p>
                      </div>
                      <input
                        type="number"
                        min={inputMin}
                        max={inputMax}
                        step="0.01"
                        aria-label={`Nota para ${component.name}`}
                        value={rawValue}
                        {...positiveNumericInputProps()}
                        onChange={(e) =>
                          setCutInputs((prev) => ({
                            ...prev,
                            [component.position]: sanitizePositiveNumericText(
                              e.target.value,
                            ),
                          }))
                        }
                        placeholder={isProgressPct ? "0 – 100%" : "Sin nota"}
                        className="w-28 shrink-0 rounded-control border border-line bg-surface px-3 py-1.5 text-right text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none"
                      />
                    </div>
                    {cutError && (
                      <p className="mt-1 text-right text-xs text-danger-ink">
                        {cutError}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-panel border border-line bg-primary-soft/20 p-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-xs text-muted">Nota estimada (NE)</p>
              <p className="mt-1 font-display text-2xl font-bold text-ink">
                {formatScore(result.estimatedGrade)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Nota definitiva (NF)</p>
              <p className="mt-1 font-display text-2xl font-bold text-ink">
                {result.finalGrade !== null
                  ? formatScore(result.finalGrade)
                  : result.reportedCount > 0
                    ? "En curso"
                    : "—"}
              </p>
            </div>
            <div className="flex flex-col items-center justify-center">
              <p className="text-xs text-muted">Estado</p>
              {result.outcome ? (
                <span
                  className={`mt-1.5 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${OUTCOME_BADGES[result.outcome].className}`}
                >
                  {OUTCOME_BADGES[result.outcome].label}
                </span>
              ) : result.reportedCount > 0 ? (
                <span className="mt-1.5 inline-flex items-center rounded-full border border-line bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-muted">
                  En curso
                </span>
              ) : (
                <span className="mt-1.5 text-sm font-medium text-muted">—</span>
              )}
            </div>
          </div>

          {config.modelType === "CUTOFFS" && (
            <p className="mt-3 text-center text-xs text-muted">
              {result.reportedCount} de {result.totalCount} cortes ingresados
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => {
              setCutInputs({});
              setSingleInput("");
            }}
            className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-primary-soft hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpiar notas
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90"
          >
            Cerrar
          </button>
        </div>
      </div>
    </Modal>
  );
}
