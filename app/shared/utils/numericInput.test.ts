import { describe, expect, it, vi } from "vitest";
import {
  blockNonNumericBeforeInput,
  blockNonNumericKeys,
  preventInvalidNumericPaste,
  sanitizePositiveNumericText,
} from "./numericInput";

function keyEvent(key: string, currentValue = "") {
  const preventDefault = vi.fn();
  return {
    event: {
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      currentTarget: { value: currentValue },
      preventDefault,
    } as never,
    preventDefault,
  };
}

function beforeInputEvent(data: string | null, currentValue = "") {
  const preventDefault = vi.fn();
  return {
    event: {
      data,
      currentTarget: { value: currentValue },
      preventDefault,
    } as never,
    preventDefault,
  };
}

function pasteEvent(text: string) {
  const preventDefault = vi.fn();
  return {
    event: {
      clipboardData: { getData: () => text },
      preventDefault,
    } as never,
    preventDefault,
  };
}

describe("numericInput", () => {
  it("bloquea letras, signos y notación científica en keydown", () => {
    for (const key of ["a", "Z", "e", "E", "+", "-", ","]) {
      const { event, preventDefault } = keyEvent(key, "3");
      blockNonNumericKeys(event);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    }

    const digit = keyEvent("4", "3.");
    blockNonNumericKeys(digit.event);
    expect(digit.preventDefault).not.toHaveBeenCalled();

    const decimalDisabled = keyEvent(".", "3");
    blockNonNumericKeys(decimalDisabled.event, { allowDecimal: false });
    expect(decimalDisabled.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("bloquea caracteres no numéricos en onBeforeInput", () => {
    const letter = beforeInputEvent("a", "3");
    blockNonNumericBeforeInput(letter.event);
    expect(letter.preventDefault).toHaveBeenCalledTimes(1);

    const negative = beforeInputEvent("-2");
    blockNonNumericBeforeInput(negative.event);
    expect(negative.preventDefault).toHaveBeenCalledTimes(1);

    const valid = beforeInputEvent("5", "3.");
    blockNonNumericBeforeInput(valid.event);
    expect(valid.preventDefault).not.toHaveBeenCalled();
  });

  it("bloquea pegado con letras o signos negativos", () => {
    const invalid = pasteEvent("3.5abc");
    preventInvalidNumericPaste(invalid.event);
    expect(invalid.preventDefault).toHaveBeenCalledTimes(1);

    const negative = pasteEvent("-4");
    preventInvalidNumericPaste(negative.event);
    expect(negative.preventDefault).toHaveBeenCalledTimes(1);

    const valid = pasteEvent(" 4.25 ");
    preventInvalidNumericPaste(valid.event);
    expect(valid.preventDefault).not.toHaveBeenCalled();
  });

  it("sanitiza cadenas dejando solo dígitos positivos", () => {
    expect(sanitizePositiveNumericText("abc-3.4.5e+2")).toBe("3.452");
    expect(sanitizePositiveNumericText("2026abc", { allowDecimal: false })).toBe("2026");
  });
});
