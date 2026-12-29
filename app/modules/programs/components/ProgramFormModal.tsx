import { FormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { useCallback, useId } from "react";
import { Form, Formik } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";
import { ApiError } from "~/shared/api/httpClient";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { BottomSheet } from "~/shared/ui/Sheet";
import { FormField } from "~/modules/institutions/components/Directory";
import { requestError, useResource } from "~/modules/institutions/hooks/useDirectory";
import { PROGRAM_SCHEDULE_LABELS, PROGRAM_SCHEDULES } from "../constants/programs";
import { programService } from "../services/programService";
import type { Program, ProgramFormValues } from "../types/program.types";
import { BeneficiariesLink } from "./ProgramTable";

export function ProgramDetail({ id, iesId, onClose, onAction }: {
  id: string; iesId: string; onClose: () => void; onAction?: (type: "edit" | "status", program: Program) => void;
}) {
  const { data, error, retry } = useResource(useCallback(async (signal: AbortSignal) => {
    const program = await programService.getById(id, signal);
    if (program.iesId !== iesId || program.id !== id) throw new Error();
    return program;
  }, [id, iesId]), "No pudimos consultar el programa.");
  return <BottomSheet open title="Detalle del programa" onOpenChange={open => { if (!open) onClose(); }}>
    {error ? <ErrorState message={error} onRetry={retry} /> : !data ? <Skeleton className="h-32" /> :
      <div className="grid gap-2 wrap-anywhere">
        <h3 className="text-xl font-bold">{data.name}</h3>
        <p className="text-muted">{data.ies.name}</p>
        <p>{PROGRAM_SCHEDULE_LABELS[data.schedule]} · {data.durationSemesters} {data.durationSemesters === 1 ? "semestre" : "semestres"} · {data.active ? "Activo" : "Inactivo"}</p>
        <BeneficiariesLink program={data} />
        {onAction && <>
          <Button onClick={() => onAction("edit", data)}>Editar programa</Button>
          <Button variant="secondary" onClick={() => onAction("status", data)}>{data.active ? "Desactivar" : "Activar"} programa</Button>
        </>}
      </div>}
  </BottomSheet>;
}

const schema = Yup.object({
  name: Yup.string().trim().required("Escribe el nombre del programa.").max(200, "Máximo 200 caracteres."),
  durationSemesters: Yup.string().required("Indica la duración.").matches(/^(?:[1-9]|1[0-9]|20)$/, "Ingresa un número entero de 1 a 20."),
  schedule: Yup.string().oneOf(PROGRAM_SCHEDULES, "Selecciona una jornada válida.").required("Selecciona una jornada."),
  reason: Yup.string().trim().max(500, "Máximo 500 caracteres."),
});

export function ProgramFormModal({ iesId, institutionName, program, onClose, onSaved }: {
  iesId: string; institutionName: string; program: Program | null; onClose: () => void; onSaved: () => void;
}) {
  const formId = useId();
  const submitOnce = useSingleSubmission();
  const memoryKey = `program:${iesId}:${program?.id ?? "new"}`;
  const initialValues: ProgramFormValues = {
    name: program?.name ?? "", durationSemesters: program ? String(program.durationSemesters) : "",
    schedule: program?.schedule ?? "DAY", reason: "",
  };
  return <Formik initialValues={initialValues} validationSchema={schema}
    onSubmit={(values, helpers) => submitOnce(async () => {
      const body = { name: values.name.trim(), durationSemesters: Number(values.durationSemesters), schedule: values.schedule };
      try {
        if (program) await programService.update(program.id, { ...body, reason: values.reason.trim() || null });
        else await programService.create({ ...body, iesId });
        forgetDraft(memoryKey);
        toast.success(program ? "Programa actualizado" : "Programa creado");
        onSaved();
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          helpers.setFieldError("name", "Ya existe un programa con este nombre y jornada en la institución.");
        } else toast.error(requestError(error, "No pudimos guardar el programa. Revisa los datos e intenta de nuevo."));
      }
    })}>
    {({ isSubmitting, dirty }) => <BottomSheet open title={program ? "Editar programa" : "Nuevo programa"}
      description={<span className="wrap-anywhere">{institutionName}</span>} onOpenChange={open => { if (!open && !isSubmitting) onClose(); }}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" className="w-full sm:w-auto" disabled={isSubmitting} onClick={() => { forgetDraft(memoryKey); onClose(); }}>Cancelar</Button>
          <Button type="submit" form={formId} className="w-full sm:w-auto" disabled={isSubmitting || !dirty}>
            {isSubmitting ? "Guardando…" : program ? "Guardar cambios" : "Crear programa"}
          </Button>
        </div>
      }>
      <Form id={formId} className="grid gap-4" noValidate>
        <FormMemory name={memoryKey} />
        <FormField name="name" label="Nombre del programa" required />
        <FormField name="durationSemesters" label="Duración en semestres (1 a 20)" type="number" required />
        <FormField name="schedule" label="Jornada" required>
          {PROGRAM_SCHEDULES.map(value => <option key={value} value={value}>{PROGRAM_SCHEDULE_LABELS[value]}</option>)}
        </FormField>
        {program && <FormField name="reason" label="Motivo del cambio (opcional)" />}
      </Form>
    </BottomSheet>}
  </Formik>;
}
