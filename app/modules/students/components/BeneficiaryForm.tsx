import { useState, type FormEvent } from "react";
import type { Institution } from "~/modules/institutions/types/institution.types";
import type { Program } from "~/modules/programs/types/program.types";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { positiveNumericInputProps } from "~/shared/utils/numericInput";
import {
  beneficiaryService,
  type Registration,
} from "../services/beneficiaryService";

export const primaryButton =
  "rounded-control bg-primary px-5 py-3 text-sm font-bold text-on-primary disabled:opacity-50 cursor-pointer";
export const secondaryButton =
  "rounded-control border border-line bg-surface px-5 py-3 text-sm font-bold text-ink disabled:opacity-50 cursor-pointer";
const control =
  "mt-1 block h-11 w-full rounded-control border border-line bg-surface px-3 disabled:opacity-50";

const personalFields = [
  {
    name: "fullName",
    label: "Nombre completo",
    placeholder: "Ej. Mariana Reyes",
    maxLength: 150,
  },
  {
    name: "documentNumber",
    label: "Número de documento",
    placeholder: "Ej. 1000123456",
    maxLength: 30,
  },
  {
    name: "email",
    label: "Correo electrónico",
    placeholder: "Ej. estudiante@correo.com",
    type: "email",
    maxLength: 254,
  },
  {
    name: "phone",
    label: "Teléfono",
    placeholder: "Ej. 3001234567",
    type: "tel",
    pattern: "[+]?[0-9]{7,15}",
  },
  {
    name: "originSchool",
    label: "Colegio de procedencia",
    placeholder: "Escribe el nombre del colegio",
    maxLength: 200,
  },
] as const;

type Field = keyof Registration;
type Errors = Partial<Record<Field, string>>;

export function BeneficiaryForm({
  institutions,
  programs,
  onClose,
  onSaved,
}: {
  institutions: Institution[];
  programs: Program[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [iesId, setIesId] = useState("");
  const [programId, setProgramId] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const options = programs.filter(
    (item) => item.iesId === iesId && item.active,
  );
  const program = options.find((item) => item.id === programId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (field: Field) => String(form.get(field) ?? "").trim();
    const data: Registration = {
      fullName: read("fullName"),
      documentNumber: read("documentNumber"),
      email: read("email"),
      phone: read("phone"),
      originSchool: read("originSchool"),
      iesId,
      programId,
      currentSemester: Number(read("currentSemester")),
      admissionDate: read("admissionDate"),
      cohortYear: Number(read("cohortYear")),
    };
    const nextErrors: Errors = {};
    for (const field of personalFields) {
      if (!data[field.name]) nextErrors[field.name] = "Completa este campo.";
    }
    if (!/^\d+$/.test(read("currentSemester")) || data.currentSemester < 1) {
      nextErrors.currentSemester = "Ingresa un número entero válido mayor o igual a 1.";
    }
    if (!/^\d{4}$/.test(read("cohortYear")) || data.cohortYear < 1900 || data.cohortYear > 9999) {
      nextErrors.cohortYear = "Ingresa un año válido de 4 dígitos.";
    }
    if (!iesId) nextErrors.iesId = "Selecciona una institución.";
    if (!program)
      nextErrors.programId = "Selecciona un programa de la institución.";
    setErrors(nextErrors);
    setError("");
    if (Object.keys(nextErrors).length) return;
    setPending(true);
    try {
      await beneficiaryService.create(data);
      onSaved();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "No se pudo registrar el beneficiario.";
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        /document/i.test(message)
      ) {
        setErrors({ documentNumber: "El documento ya está registrado." });
      } else if (
        error instanceof ApiError &&
        error.status === 409 &&
        /email|e-mail/i.test(message)
      ) {
        setErrors({ email: "El correo ya está registrado." });
      } else if (error instanceof ApiError && /semester/i.test(message)) {
        setErrors({ currentSemester: message });
      } else {
        setError(message);
      }
    } finally {
      setPending(false);
    }
  }

  const fieldError = (field: Field) =>
    errors[field] && (
      <span
        id={field + "-error"}
        role="alert"
        className="mt-1 block text-danger-ink"
      >
        {errors[field]}
      </span>
    );
  const accessibility = (field: Field) => ({
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": errors[field] ? field + "-error" : undefined,
  });

  return (
    <Modal
      isOpen
      title="Nuevo beneficiario"
      description="Registra los datos personales y académicos del estudiante."
      onClose={() => {
        if (!pending) onClose();
      }}
      wide
    >
      <form onSubmit={submit} className="space-y-5">
        <fieldset
          disabled={pending}
          className="grid gap-x-5 gap-y-3 sm:grid-cols-2"
        >
          <legend className="mb-3 font-display text-xl font-semibold">
            Datos personales
          </legend>
          {personalFields.map(({ name, label, placeholder, ...props }) => (
            <label
              key={name}
              className={
                "text-sm " + (name === "originSchool" ? "sm:col-span-2" : "")
              }
            >
              {label}
              <input
                {...props}
                {...accessibility(name)}
                name={name}
                placeholder={placeholder}
                required
                className={control}
              />
              {fieldError(name)}
            </label>
          ))}
        </fieldset>
        <div className="border-t border-line" />
        <fieldset disabled={pending} className="space-y-3">
          <legend className="mb-3 font-display text-xl font-semibold">
            Datos académicos
          </legend>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-x-5">
            <label className="text-sm">
              Institución de educación superior
              <select
                {...accessibility("iesId")}
                value={iesId}
                required
                className={control}
                onChange={(event) => {
                  setIesId(event.target.value);
                  setProgramId("");
                  setErrors((previous) => ({
                    ...previous,
                    iesId: undefined,
                    programId: undefined,
                    currentSemester: undefined,
                  }));
                }}
              >
                <option value="">Selecciona una institución</option>
                {institutions.map((ies) => (
                  <option key={ies.id} value={ies.id}>
                    {ies.name}
                  </option>
                ))}
              </select>
              {fieldError("iesId")}
            </label>
            <label className="text-sm">
              Programa académico
              <select
                {...accessibility("programId")}
                value={programId}
                required
                disabled={!iesId || !options.length}
                className={control}
                onChange={(event) => setProgramId(event.target.value)}
              >
                <option value="">
                  {!iesId
                    ? "Selecciona primero una institución"
                    : options.length
                      ? "Selecciona un programa"
                      : "Sin programas activos"}
                </option>
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {fieldError("programId")}
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 sm:gap-x-5">
            <label className="text-sm">
              Semestre actual
              <input
                {...accessibility("currentSemester")}
                name="currentSemester"
                type="number"
                min={1}
                max={program?.durationSemesters}
                step={1}
                {...positiveNumericInputProps({ allowDecimal: false })}
                placeholder="Ej. 1"
                required
                className={control}
              />
              {fieldError("currentSemester")}
            </label>
            <label className="text-sm">
              Fecha de ingreso
              <input
                {...accessibility("admissionDate")}
                name="admissionDate"
                type="date"
                required
                className={control}
              />
              {fieldError("admissionDate")}
            </label>
            <label className="text-sm">
              Año de convocatoria
              <input
                {...accessibility("cohortYear")}
                name="cohortYear"
                type="number"
                min={1900}
                max={9999}
                step={1}
                {...positiveNumericInputProps({ allowDecimal: false })}
                placeholder="Ej. 2026"
                required
                className={control}
              />
              {fieldError("cohortYear")}
            </label>
          </div>
        </fieldset>
        <p className="text-sm text-muted">Todos los campos son obligatorios.</p>
        {error && (
          <p role="alert" className="text-sm text-danger-ink">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-5">
          <button
            type="button"
            className={secondaryButton}
            onClick={onClose}
            disabled={pending}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className={primaryButton}
            disabled={pending || !program}
          >
            {pending ? "Registrando…" : "Registrar beneficiario"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
