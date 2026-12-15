import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "~/shared/components/Modal";
import { programService } from "../services/programService";
import type { Program } from "../types/program.types";

interface ProgramStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  program: Program | null;
}

const INPUT_CLASS =
  "w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none";

export function ProgramStatusModal({
  isOpen,
  onClose,
  onSuccess,
  program,
}: ProgramStatusModalProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setReason("");
    setError(null);
    setIsSubmitting(false);
  }, [isOpen, program?.id]);

  if (!program) return null;

  const willActivate = !program.active;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await programService.updateStatus(program.id, {
        active: willActivate,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      onSuccess();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el estado del programa.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={willActivate ? "Activar programa" : "Desactivar programa"}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-muted">
          {willActivate
            ? `El programa "${program.name}" podrá recibir nuevos beneficiarios.`
            : `El programa "${program.name}" dejará de admitir nuevos beneficiarios; los existentes se conservan.`}
        </p>

        {error && (
          <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-risk-high">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="status-reason" className="mb-1.5 block text-sm font-medium text-ink">
            Motivo (opcional)
          </label>
          <textarea
            id="status-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Describe brevemente el motivo del cambio de estado..."
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-control border border-line px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:bg-primary-soft disabled:opacity-50 motion-reduce:transition-none"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-control bg-secondary px-4 py-2 text-sm font-medium text-white transition-opacity duration-150 ease-out enabled:hover:opacity-90 enabled:active:opacity-80 disabled:opacity-50 motion-reduce:transition-none"
          >
            {isSubmitting
              ? "Guardando..."
              : willActivate
                ? "Activar programa"
                : "Desactivar programa"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
