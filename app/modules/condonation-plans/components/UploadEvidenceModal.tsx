import { useId, useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { EVIDENCE_ACCEPT } from "~/modules/follow-ups/services/lifeProjectEvidenceService";
import { errorText } from "~/modules/students/utils/errors";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { Button } from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import {
  fileProblem, MAX_EVIDENCE_DESCRIPTION, planEvidenceService, type EvidencePlan, type PlanEvidence,
} from "../services/planEvidenceService";

/** Uploads a file to a plan (F10), or the corrected version of a rejected one, which is kept. */
export function UploadEvidenceModal({ plan, previous, onClose, onUploaded, onConflict }: {
  plan: EvidencePlan;
  previous?: PlanEvidence;
  onClose: () => void;
  onUploaded: () => void;
  /** 409: the plan no longer takes files or the file already has a newer version. */
  onConflict: () => void;
}) {
  const id = useId();
  const submitOnce = useSingleSubmission();
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Not a <form>: the student opens this inside the form of their plan, and browsers stop a nested submit
  // before React sees it, so the page would reload without uploading the file.
  function submit() {
    const problem = file ? fileProblem(file) : "Selecciona un archivo.";
    if (!file || problem) { setError(problem); return; }
    void submitOnce(async () => {
      setBusy(true);
      setError("");
      try {
        await planEvidenceService.upload(plan, file, description, previous);
        toast.success(previous ? "Archivo reemplazado" : "Archivo subido");
        onUploaded();
      } catch (cause) {
        setError(errorText(cause, "No se pudo subir el archivo."));
        if (cause instanceof ApiError && cause.status === 409) onConflict();
      } finally {
        setBusy(false);
      }
    });
  }

  return (
    <Modal isOpen onClose={onClose} closeDisabled={busy} size="md" blurBackdrop
      title={previous ? "Reemplazar archivo" : "Subir archivo"}
      description={previous
        ? "El archivo rechazado se conserva. La nueva versión queda pendiente de revisión."
        : "El archivo queda pendiente hasta que la Secretaría lo revise."}>
      <div className="grid gap-4">
        {previous?.reviewComment && (
          <div className="rounded-[12px] border border-line bg-surface-2 px-4 py-3 text-sm">
            <p className="text-xs text-muted">Motivo del rechazo</p>
            <p className="mt-1 whitespace-pre-line text-ink [overflow-wrap:anywhere]">{previous.reviewComment}</p>
          </div>
        )}
        <div>
          <label htmlFor={`${id}-file`} className="field-label"><span aria-hidden className="text-danger">* </span>Archivo</label>
          <input id={`${id}-file`} type="file" accept={EVIDENCE_ACCEPT} required disabled={busy}
            aria-invalid={!!error} aria-describedby={`${id}-note`}
            className="input min-w-0 file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:text-sm file:font-semibold file:text-ink"
            onChange={(event) => {
              const selected = event.target.files?.[0] ?? null;
              setFile(selected);
              setError(selected ? fileProblem(selected) : "");
            }} />
          <p id={`${id}-note`} role={error ? "alert" : undefined} className={error ? "field-error" : "field-hint"}>
            {error || "PDF, Word, JPG o PNG · máximo 10 MB."}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-description`} className="field-label">Descripción (opcional)</label>
          <textarea id={`${id}-description`} className="input min-h-24 min-w-0 resize-y py-3" disabled={busy}
            maxLength={MAX_EVIDENCE_DESCRIPTION} value={description} onChange={(event) => setDescription(event.target.value)} />
          <p className="field-hint">Qué contiene el archivo o qué se corrigió.</p>
        </div>
        <div className="modal-footer -mx-6 -mb-6">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button disabled={busy} onClick={submit}><Upload size={16} aria-hidden />{busy ? "Subiendo…" : previous ? "Reemplazar" : "Subir archivo"}</Button>
        </div>
      </div>
    </Modal>
  );
}
