import { useRemembered } from "~/shared/useRemembered";
import { forgetDraft } from "~/shared/draftMemory";
import { assignmentDraftKey } from "../utils/assignmentDraft";
import { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { useUsuario } from "~/features/auth/session";
import { loadInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { notifyDataChanged } from "~/shell/data";
import { Button, ErrorState, SegmentedControl, Skeleton } from "~/shared/ui/primitives";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { gradingService } from "../services/gradingService";
import type { GradingAssignment, PeriodOption, ProgramOption } from "../types/grading.types";
import { formatDate } from "../utils/labels";
import { Field, Select } from "./fields";

export interface VersionChoice { id: string; label: string }

const PERIOD_STATUS: Record<PeriodOption["status"], string> = { OPEN: "Abierto", SCHEDULED: "Programado", CLOSED: "Cerrado" };

/** First open period, otherwise the nearest scheduled one: the usual start of validity. */
function defaultPeriod(periods: PeriodOption[]) {
  return periods.find((period) => period.status === "OPEN")
    ?? [...periods].filter((period) => period.status === "SCHEDULED").sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
}

/**
 * Puts a published version in force for an IES (or one of its programs) from a period.
 * The server closes the previous assignment of the same destination.
 */
export function AssignmentForm({ versions, fixedIesId, onAssigned, onCancel, cancelLabel = "Cancelar", formId, hideActions = false }: {
  /** One fixed version or the list of published versions to choose from. */
  versions: VersionChoice[];
  fixedIesId?: string;
  onAssigned: (assignment: GradingAssignment) => void;
  onCancel?: () => void;
  cancelLabel?: string;
  formId?: string;
  hideActions?: boolean;
}) {
  const autoId = useId();
  const resolvedFormId = formId ?? autoId;
  const usuario = useUsuario();
  const scopedIes = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : undefined;
  const lockedIes = scopedIes ?? fixedIesId;

  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [programsLoading, setProgramsLoading] = useState(false);
  const [programsError, setProgramsError] = useState("");
  const [reload, setReload] = useState(0);
  const [programsReload, setProgramsReload] = useState(0);

  const memoryKey = assignmentDraftKey(versions, fixedIesId);
  const [versionId, setVersionId] = useRemembered(`${memoryKey}/version`, versions.length === 1 ? versions[0].id : "");
  const [iesId, setIesId] = useRemembered(`${memoryKey}/ies`, lockedIes ?? "");
  const [scope, setScope] = useRemembered<"ies" | "program">(`${memoryKey}/scope`, "ies");
  const [programId, setProgramId] = useRemembered(`${memoryKey}/program`, "");
  // `null` until the user picks one: meanwhile, the usual start of validity.
  const [chosenPeriodId, setPeriodId] = useRemembered<string | null>(`${memoryKey}/period`, null);
  const periodId = chosenPeriodId ?? defaultPeriod(periods)?.id ?? "";
  const [decision, setDecision] = useRemembered<"" | "KEEP" | "REQUEST_REVIEW">(`${memoryKey}/decision`, "");
  const [reason, setReason] = useRemembered(`${memoryKey}/reason`, "");
  const [attempted, setAttempted] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setLoadError("");
    Promise.all([gradingService.listPeriods(signal), lockedIes ? Promise.resolve<Institution[]>([]) : loadInstitutions()])
      .then(([periodList, iesList]) => {
        if (signal.aborted) return;
        const open = periodList.filter((period) => period.status !== "CLOSED").sort((a, b) => b.startDate.localeCompare(a.startDate));
        setPeriods(open);
        setInstitutions([...iesList].sort((a, b) => a.name.localeCompare(b.name, "es")));
      })
      .catch((cause: unknown) => { if (!signal.aborted) setLoadError(cause instanceof Error ? cause.message : "No se pudieron cargar los datos."); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [lockedIes, reload]);

  useEffect(() => {
    if (scope !== "program" || !iesId) return;
    const controller = new AbortController();
    const { signal } = controller;
    setProgramsLoading(true);
    setProgramsError("");
    gradingService.listPrograms(iesId, signal)
      .then((list) => { if (!signal.aborted) setPrograms(list.filter((program) => program.active).sort((a, b) => a.name.localeCompare(b.name, "es"))); })
      .catch((cause: unknown) => { if (!signal.aborted) setProgramsError(cause instanceof Error ? cause.message : "No se pudieron cargar los programas."); })
      .finally(() => { if (!signal.aborted) setProgramsLoading(false); });
    return () => controller.abort();
  }, [scope, iesId, programsReload]);

  const errors = useMemo(() => {
    const found: Record<string, string> = {};
    if (!versions.some(v => v.id === versionId)) found.version = "Elige la versión publicada.";
    if (!iesId || (!lockedIes && !institutions.some(i => i.id === iesId))) found.ies = "Elige la institución.";
    if (scope === "program" && !programs.some(p => p.id === programId)) found.program = "Elige el programa.";
    if (!periods.some(p => p.id === periodId && p.status !== "CLOSED")) found.period = "Elige el periodo desde el que rige.";
    if (decision && !reason.trim()) found.reason = "Explica la decisión para las fichas con notas.";
    if (reason.trim().length > 500) found.reason = "Máximo 500 caracteres.";
    return found;
  }, [versionId, iesId, scope, programId, periodId, reason, decision, versions, lockedIes, institutions, programs, periods]);
  const show = (key: string) => (attempted ? errors[key] : undefined);

  const iesName = lockedIes
    ? undefined
    : institutions.find((ies) => ies.id === iesId)?.name;
  const period = periods.find((item) => item.id === periodId);
  const program = programs.find((item) => item.id === programId);
  const version = versions.find((item) => item.id === versionId);

  const submit = () => {
    setAttempted(true);
    if (Object.keys(errors).length) return;
    setConfirming(true);
  };

  if (loading) {
    return <div className="grid gap-3" aria-busy="true"><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-2/3" /></div>;
  }
  if (loadError) return <ErrorState message={loadError} onRetry={() => setReload((value) => value + 1)} />;

  return (
    <form id={resolvedFormId} noValidate className="grid gap-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {versions.length === 1 ? (
        <div>
          <span className="field-label">Versión</span>
          <p className="text-[16px] text-ink">{versions[0].label}</p>
        </div>
      ) : (
        <Field label="Versión publicada" error={show("version")}
          hint={versions.length === 0 ? "No hay versiones publicadas. Publica un modelo antes de asignarlo." : undefined}>
          {({ id, describedBy, invalid }) => (
            <Select id={id} aria-describedby={describedBy} invalid={invalid} value={versionId} onChange={(event) => setVersionId(event.target.value)}>
              <option value="">Elige una versión</option>
              {versions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </Select>
          )}
        </Field>
      )}

      {!lockedIes && (
        <Field label="Institución" error={show("ies")}>
          {({ id, describedBy, invalid }) => (
            <Select id={id} aria-describedby={describedBy} invalid={invalid} value={iesId}
              onChange={(event) => { setIesId(event.target.value); setProgramId(""); setPrograms([]); }}>
              <option value="">Elige una institución</option>
              {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
            </Select>
          )}
        </Field>
      )}

      <div className="grid gap-2">
        <span className="field-label mb-0">Aplica a</span>
        <SegmentedControl label="Aplica a" value={scope}
          options={[{ value: "ies", label: "Toda la IES" }, { value: "program", label: "Un programa" }]}
          onChange={(next) => { setScope(next); setProgramId(""); }} />
      </div>

      {scope === "program" && (
        programsError ? <ErrorState message={programsError} onRetry={() => setProgramsReload((value) => value + 1)} /> : (
          <Field label="Programa" error={show("program")}
            hint={!iesId ? "Primero elige la institución." : programsLoading ? "Cargando programas…" : programs.length === 0 ? "Esta institución no tiene programas activos." : "El programa usará este modelo en lugar del de la institución."}>
            {({ id, describedBy, invalid }) => (
              <Select id={id} aria-describedby={describedBy} invalid={invalid} value={programId}
                disabled={!iesId || programsLoading} onChange={(event) => setProgramId(event.target.value)}>
                <option value="">Elige un programa</option>
                {programs.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </Select>
            )}
          </Field>
        )
      )}

      <Field label="Rige desde el periodo" error={show("period")}
        hint={periods.length === 0 ? "No hay periodos abiertos ni programados." : "Los periodos cerrados no se recalculan con una versión nueva."}>
        {({ id, describedBy, invalid }) => (
          <Select id={id} aria-describedby={describedBy} invalid={invalid} value={periodId} onChange={(event) => setPeriodId(event.target.value)}>
            <option value="">Elige un periodo</option>
            {periods.map((item) => (
              <option key={item.id} value={item.id}>{item.code} · {PERIOD_STATUS[item.status]} · desde {formatDate(item.startDate)}</option>
            ))}
          </Select>
        )}
      </Field>

      <Field label="Si existen fichas con notas" hint="Si hay fichas afectadas, se requiere una decisión explícita y un motivo.">
        {({ id, describedBy }) => (
          <Select id={id} aria-describedby={describedBy} value={decision}
            onChange={event => setDecision(event.target.value as typeof decision)}>
            <option value="">Sin decisión</option>
            <option value="KEEP">Conservar las fichas con notas</option>
            <option value="REQUEST_REVIEW">Solicitar revisión</option>
          </Select>
        )}
      </Field>
      <Field label={decision ? "Motivo obligatorio" : "Motivo (opcional)"} error={show("reason")} hint="Queda en el historial de asignaciones.">
        {({ id, describedBy, invalid }) => (
          <textarea id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} rows={3} maxLength={500}
            className="input min-h-[96px] resize-y" value={reason} onChange={(event) => setReason(event.target.value)} />
        )}
      </Field>

      {!hideActions && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel && <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => { forgetDraft(memoryKey); onCancel(); }}>{cancelLabel}</Button>}
          <Button type="submit" className="w-full sm:w-auto" disabled={versions.length === 0}>Asignar modelo</Button>
        </div>
      )}

      <ConfirmationDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Asignar este modelo?"
        description={(
          <>
            {version?.label ?? "La versión"} regirá para {scope === "program" ? (program?.name ?? "el programa") : (iesName ?? "la institución")} desde
            el periodo {period?.code ?? ""}. {decision === "KEEP" ? "Se conservarán las fichas con notas." : decision === "REQUEST_REVIEW" ? "Se solicitará revisión de las fichas con notas." : ""} La asignación anterior del mismo destino se cierra y los periodos cerrados conservan su modelo.
          </>
        )}
        confirmLabel="Asignar"
        onConfirm={async () => {
          const assignment = await gradingService.createAssignment(iesId, {
            versionId,
            fromPeriodId: periodId,
            ...(decision ? { gradedRecords: decision } : {}),
            programId: scope === "program" ? programId : null,
            reason: reason.trim() ? reason.trim() : null,
          });
          forgetDraft(memoryKey);
          notifyDataChanged();
          toast.success("Modelo asignado.");
          onAssigned(assignment);
        }}
      />
    </form>
  );
}
