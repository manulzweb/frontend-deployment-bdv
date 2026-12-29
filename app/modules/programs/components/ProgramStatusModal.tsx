import { useRemembered } from "~/shared/useRemembered";
import { toast } from "sonner";
import { ApiError } from "~/shared/api/httpClient";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { requestError } from "~/modules/institutions/hooks/useDirectory";
import { programService } from "../services/programService";
import type { Program } from "../types/program.types";

export function ProgramStatusModal({ program, onSaved, onClose }: {
  program: Program; onSaved: () => void; onClose: () => void;
}) {
  const memoryKey = `program-status:${program.id}`;
  const [reason, setReason] = useRemembered(memoryKey, "");
  const action = program.active ? "Desactivar" : "Activar";
  return <ConfirmationDialog open memoryKey={memoryKey} onOpenChange={open => { if (!open) onClose(); }}
    title={`${action} programa`} confirmLabel={action} tone={program.active ? "danger" : "primary"}
    description={<span className="wrap-anywhere">{program.name} · {program.ies.name}
      {program.active && <span className="mt-2 block">Los beneficiarios y sus notas se conservarán.</span>}
    </span>}
    onConfirm={async () => {
      try {
        await programService.updateStatus(program.id, { active: !program.active, reason: reason.trim() || null });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          throw new Error("El programa ya tiene ese estado. Cierra el diálogo y vuelve a consultar el programa.");
        }
        throw new Error(requestError(error, "No pudimos cambiar el estado. Intenta de nuevo."));
      }
      toast.success(program.active ? "Programa desactivado" : "Programa activado");
      onSaved();
    }}>
    <div className="grid gap-1.5">
      <label htmlFor="program-reason" className="field-label mb-0">Motivo (opcional)</label>
      <textarea className="input min-h-[88px] resize-y" rows={3} id="program-reason" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
    </div>
  </ConfirmationDialog>;
}
