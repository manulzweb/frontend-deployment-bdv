import type { ClipboardEvent, InputEvent, KeyboardEvent } from "react";

export interface NumericInputOptions {
  allowDecimal?: boolean;
}

const CONTROL_KEYS = new Set([
  "Backspace",
  "Delete",
  "Tab",
  "Escape",
  "Enter",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
]);

/**
 * Blocks letters, negative signs, `+`, and scientific notation (`e`/`E`) on
 * `keydown` for numeric inputs.
 */
export function blockNonNumericKeys(
  event: KeyboardEvent<HTMLInputElement>,
  { allowDecimal = true }: NumericInputOptions = {},
): void {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (CONTROL_KEYS.has(event.key)) return;
  if (/^[0-9]$/.test(event.key)) return;

  if (
    allowDecimal &&
    event.key === "." &&
    !event.currentTarget.value.includes(".")
  ) {
    return;
  }

  event.preventDefault();
}

/**
 * Blocks non-numeric text from IME, dead keys, or soft keyboards before it
 * enters the input element.
 */
export function blockNonNumericBeforeInput(
  event: InputEvent<HTMLInputElement>,
  { allowDecimal = true }: NumericInputOptions = {},
): void {
  const data = event.data;
  if (!data) return;

  const pattern = allowDecimal ? /^[0-9.]+$/ : /^[0-9]+$/;
  if (!pattern.test(data)) {
    event.preventDefault();
    return;
  }

  if (
    allowDecimal &&
    data.includes(".") &&
    event.currentTarget.value.includes(".")
  ) {
    event.preventDefault();
  }
}

/** Strips non-numeric characters (including minus signs and letters). */
export function sanitizePositiveNumericText(
  raw: string,
  { allowDecimal = true }: NumericInputOptions = {},
): string {
  const cleaned = raw.replace(allowDecimal ? /[^0-9.]/g : /[^0-9]/g, "");
  if (!allowDecimal) return cleaned;

  const dotIndex = cleaned.indexOf(".");
  if (dotIndex === -1) return cleaned;
  return (
    cleaned.slice(0, dotIndex + 1) +
    cleaned.slice(dotIndex + 1).replaceAll(".", "")
  );
}

/** Prevents pasting non-numeric or negative text into numeric inputs. */
export function preventInvalidNumericPaste(
  event: ClipboardEvent<HTMLInputElement>,
  options: NumericInputOptions = {},
): void {
  const pasted = event.clipboardData.getData("text");
  const trimmed = pasted.trim();
  const sanitized = sanitizePositiveNumericText(trimmed, options);
  if (sanitized === "" || sanitized !== trimmed) {
    event.preventDefault();
  }
}

/** Props helper to prevent letters, signs, and invalid pastes on numeric inputs. */
export function positiveNumericInputProps(options: NumericInputOptions = {}) {
  const allowDecimal = options.allowDecimal ?? true;
  return {
    inputMode: (allowDecimal ? "decimal" : "numeric") as "decimal" | "numeric",
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) =>
      blockNonNumericKeys(e, options),
    onBeforeInput: (e: InputEvent<HTMLInputElement>) =>
      blockNonNumericBeforeInput(e, options),
    onPaste: (e: ClipboardEvent<HTMLInputElement>) =>
      preventInvalidNumericPaste(e, options),
  };
}

/** True when `value` is finite and has at most `maxDecimals` decimal places. */
export function hasAtMostDecimals(value: number, maxDecimals = 2): boolean {
  if (!Number.isFinite(value)) return false;
  const factor = 10 ** maxDecimals;
  return Math.abs(value * factor - Math.round(value * factor)) < 1e-6;
}
