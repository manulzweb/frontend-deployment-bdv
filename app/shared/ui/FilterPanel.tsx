import { useId, useState, type ReactNode } from "react";
import { Button, SearchField, Surface } from "./primitives";

const COLUMNS = {
  4: { grid: "@[58rem]:grid-cols-4", actions: "@[58rem]:col-span-1 @[58rem]:col-start-4 @[58rem]:justify-end" },
  5: { grid: "@[64rem]:grid-cols-5", actions: "@[64rem]:col-start-4 @[64rem]:justify-end" },
};

/** On a phone the filters start closed, so the list is the first thing seen. */
export function FilterDisclosure({ children, active }: { children: ReactNode; active?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="grid min-w-0 gap-3">
      <Button variant="secondary" className="sm:hidden" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {open ? "Ocultar filtros" : active ? "Filtros (aplicados)" : "Filtros"}
      </Button>
      <div id={id} className={open ? "min-w-0" : "min-w-0 max-sm:hidden"}>{children}</div>
    </div>
  );
}

/**
 * Filters of a list, above it, with every field of the same width. The fields edit a draft: nothing is requested
 * until the form is submitted. `onClear` is only passed while there is something to clear. `columns` is the number of columns
 * on wide screens: choose the one that leaves room for the buttons in the last row.
 */
export function FilterPanel({ children, onSubmit, onClear, disabled, error, submitLabel = "Filtrar", columns = 4 }: {
  children: ReactNode;
  onSubmit: () => void;
  onClear?: () => void;
  disabled?: boolean;
  error?: string;
  submitLabel?: string;
  columns?: keyof typeof COLUMNS;
}) {
  return (
    <FilterDisclosure active={!!onClear}>
    <Surface className="@container p-4 sm:p-5">
      <form noValidate onSubmit={(event) => { event.preventDefault(); onSubmit(); }}
        className={`grid items-end gap-4 @[30rem]:grid-cols-2 ${COLUMNS[columns].grid}`}>
        {children}
        <div className={`flex gap-2 @[30rem]:col-span-2 ${COLUMNS[columns].actions}`}>
          {onClear && <Button variant="secondary" disabled={disabled} onClick={onClear}>Limpiar</Button>}
          <Button type="submit" disabled={disabled}>{submitLabel}</Button>
        </div>
      </form>
      {error && <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p>}
    </Surface>
    </FilterDisclosure>
  );
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="field-label mb-0">{label}</span>
      {children}
    </label>
  );
}

/** Select whose empty choice, "Todos", means no filter. */
export function FilterSelect<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T | "";
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T | "") => void;
}) {
  return (
    <FilterField label={label}>
      <select className="input" value={value}
        onChange={(event) => onChange(options.find((option) => option.value === event.target.value)?.value ?? "")}>
        <option value="">Todos</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </FilterField>
  );
}

export function FilterSearch({ label, placeholder, value, onChange, maxLength = 150 }: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <span aria-hidden className="field-label mb-0">{label}</span>
      <SearchField label={label} placeholder={placeholder} value={value} onChange={onChange} maxLength={maxLength} enterKeyHint="search" />
    </div>
  );
}
