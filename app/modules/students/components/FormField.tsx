import { useField } from "formik";
import type { ComponentProps, ReactNode } from "react";

type FieldProps = Omit<ComponentProps<"input">, "name"> & {
  name: string;
  label: string;
  hint?: ReactNode;
  className?: string;
};

/** Labeled Formik input: the error appears next to the field once it was touched. */
export function FormField({ name, label, hint, className, ...props }: FieldProps) {
  const [field, meta] = useField(name);
  const invalid = Boolean(meta.touched && meta.error);
  const describedBy = [hint ? `${name}-hint` : "", invalid ? `${name}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={name} className="field-label">{label}</label>
      <input {...field} {...props} id={name} className="input" aria-invalid={invalid} aria-describedby={describedBy} />
      {hint && !invalid && <p id={`${name}-hint`} className="field-hint">{hint}</p>}
      {invalid && <p id={`${name}-error`} className="field-error">{meta.error}</p>}
    </div>
  );
}
