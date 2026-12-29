import { useEffect, useRef } from "react";
import { useFormikContext, type FormikContextType } from "formik";
import { recallDraft, saveDraft } from "../draftMemory";

/**
 * Remembers what was typed in a Formik form: restores it when the form opens and saves every change.
 * Call `forgetDraft(name)` after saving or cancelling. `omit` leaves out what cannot be restored,
 * such as a chosen file.
 */
export function useFormMemory<T extends object>(name: string, form: Pick<FormikContextType<T>, "values" | "initialValues" | "setValues">, { omit = [], onRestore }: {
  omit?: Array<keyof T>; onRestore?: (values: T) => void;
} = {}) {
  const { values, initialValues, setValues } = form;
  const seen = useRef<T | null>(null);
  useEffect(() => {
    if (seen.current === values) return;
    const first = seen.current === null;
    seen.current = values;
    const base = JSON.stringify(initialValues);
    if (first) {
      const draft = recallDraft<T>(name, base);
      if (!draft) return;
      void setValues(draft, false);
      onRestore?.(draft);
      return;
    }
    const kept = { ...values };
    for (const key of omit) kept[key] = initialValues[key];
    saveDraft(name, base, kept);
  });
}

/** `useFormMemory` for the forms written with `<Formik>`: place it inside the form. */
export function FormMemory<T extends object>({ name, ...options }: { name: string; omit?: Array<keyof T>; onRestore?: (values: T) => void }) {
  useFormMemory<T>(name, useFormikContext<T>(), options);
  return null;
}
