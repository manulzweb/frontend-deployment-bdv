import { useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Student } from "~/modules/students/types/student.types";
import { matchesQuery } from "../utils/search";

/** Most students rendered at once; typing narrows the list. */
const MAX_RESULTS = 50;

const label = (student: Student) => `${student.fullName} · ${student.documentNumber}`;

/**
 * Student picker that filters as the user types: any part of the name or the document, with
 * spaces and in any order. `value` is the selected student id; typing again clears it.
 */
export function StudentCombobox({ id, students, value, initialQuery = "", onChange, onBlur, invalid, describedBy }: {
  id: string;
  students: Student[];
  value: string;
  initialQuery?: string;
  onChange: (studentId: string) => void;
  onBlur: () => void;
  invalid: boolean;
  describedBy?: string;
}) {
  const listId = useId();
  const selected = students.find((student) => student.id === value);
  const [query, setQuery] = useState(selected ? label(selected) : initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  // With a student chosen the text is its label: show the whole list again, not only that match.
  const matches = useMemo(
    () => (selected ? students : students.filter((s) => matchesQuery(`${s.fullName} ${s.documentNumber}`, query))),
    [students, query, selected],
  );
  const shown = matches.slice(0, MAX_RESULTS);

  function choose(student: Student) {
    onChange(student.id);
    setQuery(label(student));
    setOpen(false);
  }

  function move(step: number) {
    if (!open) { setOpen(true); return; }
    if (shown.length === 0) return;
    const next = (active + step + shown.length) % shown.length;
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className="relative min-w-0">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[active] ? `${listId}-${shown[active].id}` : undefined}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        autoComplete="off"
        placeholder="Escribe el nombre o el documento"
        className="input min-w-0 pr-10"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
          if (value) onChange("");
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => { setOpen(false); onBlur(); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
          else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
          else if (event.key === "Enter" && open && shown[active]) { event.preventDefault(); choose(shown[active]); }
          else if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
        }}
      />
      <ChevronDown size={18} aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
      {open && (
        <ul ref={listRef} id={listId} role="listbox" aria-label="Estudiantes"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-[12px] border border-line bg-surface py-1 shadow-[var(--shadow-float)]">
          {shown.length === 0 ? (
            <li className="px-4 py-2.5 text-sm text-muted">Ningún estudiante coincide con “{query.trim()}”.</li>
          ) : shown.map((student, index) => (
            <li key={student.id} id={`${listId}-${student.id}`} role="option" aria-selected={student.id === value}
              className={`cursor-pointer px-4 py-2.5 text-sm text-ink ${index === active ? "bg-surface-2" : ""} ${student.id === value ? "font-semibold" : ""}`}
              // mousedown keeps the focus in the input, so blur does not close the list first.
              onMouseDown={(event) => { event.preventDefault(); choose(student); }}
              onMouseEnter={() => setActive(index)}>
              {student.fullName} <span className="text-muted">· {student.documentNumber}</span>
            </li>
          ))}
          {matches.length > MAX_RESULTS && (
            <li className="px-4 py-2 text-[13px] text-muted">Hay {matches.length - MAX_RESULTS} más; sigue escribiendo para acotar.</li>
          )}
        </ul>
      )}
    </div>
  );
}
