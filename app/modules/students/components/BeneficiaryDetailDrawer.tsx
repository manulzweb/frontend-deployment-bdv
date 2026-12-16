import { useEffect, useState, type FormEvent } from "react";
import { Drawer, DrawerBackdrop, DrawerContent } from "@ui-sdk/react/drawer";
import { todayInBogota } from "~/modules/follow-ups/utils/followUpPreview";
import { DETAIL_DRAWER_CONTENT_CLASS, STATUS_INPUT_CLASS, StudentDetailSummary } from "./StudentDetailSummary";
import { STUDENT_STATUS_BADGES, STUDENT_STATUS_TRANSITIONS } from "../constants/status";
import { studentService } from "../services/studentService";
import type { Student, StudentStatus } from "../types/student.types";

interface BeneficiaryDetailDrawerProps {
  isOpen: boolean;
  student: Student | null;
  institutionName: string | undefined;
  onClose: () => void;
  onUpdated?: (student: Student) => void;
}

/** Detail drawer of the "Beneficiarios" screen, with the editable "Cambiar estado" form. */
export function BeneficiaryDetailDrawer({ isOpen, student, institutionName, onClose, onUpdated }: BeneficiaryDetailDrawerProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <Drawer
      side="right"
      open={isOpen}
      physics={{ response: isOpen ? 0.13 : 0.09, dampingRatio: 1 }}
      dismissible={!isSubmitting}
      onOpenChange={(open) => { if (!open) onClose(); }}
    >
      <DrawerBackdrop className="bg-black/35 motion-reduce:opacity-100!" />
      <DrawerContent data-drawer-no-drag="" className={DETAIL_DRAWER_CONTENT_CLASS}>
        {student && (
          <StudentDetailSummary key={student.id} student={student} institutionName={institutionName} closeDisabled={isSubmitting}>
            <StatusChangeForm
              student={student}
              onUpdated={onUpdated}
              isSubmitting={isSubmitting}
              setIsSubmitting={setIsSubmitting}
            />
          </StudentDetailSummary>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function StatusChangeForm({ student, onUpdated, isSubmitting, setIsSubmitting }: {
  student: Student;
  onUpdated?: (student: Student) => void;
  isSubmitting: boolean;
  setIsSubmitting: (busy: boolean) => void;
}) {
  const [nextStatus, setNextStatus] = useState<StudentStatus | "">("");
  const [reason, setReason] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(() => todayInBogota());
  const [reasonInvalid, setReasonInvalid] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const studentId = student.id;
  const studentStatus = student.status;

  useEffect(() => {
    setFeedbackMessage(null);
  }, [studentId]);

  useEffect(() => {
    if (!studentStatus) return;
    // Start from the current status: the user picks a different one to change it.
    setNextStatus(studentStatus);
    setReason("");
    setReasonInvalid(false);
    setErrorMessage(null);
  }, [studentId, studentStatus]);

  const allowedTransitions = STUDENT_STATUS_TRANSITIONS[student.status];
  const statusOptions = [student.status, ...allowedTransitions.filter((status) => status !== student.status)];
  const hasStatusChange = nextStatus !== "" && nextStatus !== student.status;

  const handleStatusSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!nextStatus || nextStatus === student.status) return;
    const trimmedReason = reason.trim();
    setReasonInvalid(!trimmedReason || trimmedReason.length > 500);
    if (!trimmedReason) {
      setErrorMessage("El motivo del cambio de estado es obligatorio.");
      return;
    }
    if (trimmedReason.length > 500) {
      setErrorMessage("El motivo no puede superar 500 caracteres.");
      return;
    }
    setErrorMessage(null);
    setFeedbackMessage(null);
    setIsSubmitting(true);
    try {
      const updated = await studentService.updateStatus(student.id, {
        status: nextStatus,
        reason: trimmedReason,
        effectiveDate,
      });
      onUpdated?.(updated);
      setFeedbackMessage("Estado actualizado correctamente.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el estado del beneficiario.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-control border border-line bg-canvas px-3.5 py-3">
      <p className="font-display text-sm font-semibold">Cambiar estado</p>
      {feedbackMessage && (
        <p
          role="status"
          className="rounded-control border border-secondary/30 bg-secondary-soft px-3 py-2 text-[12px] text-ink"
        >
          {feedbackMessage}
        </p>
      )}
      {allowedTransitions.length === 0 && (
        <p className="text-[13px] text-muted">
          No hay cambios de estado disponibles para el estado actual.
        </p>
      )}
      <form onSubmit={handleStatusSubmit} className="flex flex-col gap-2.5">
        {errorMessage && (
          <p
            id="student-change-error" role="alert"
            className="rounded-control border border-risk-high/30 bg-risk-high/10 px-3 py-2 text-[12px] text-ink"
          >
            {errorMessage}
          </p>
        )}

        <label className="text-[12px] text-muted" htmlFor="student-next-status">
          Nuevo estado
          <select
            id="student-next-status"
            value={nextStatus}
            disabled={isSubmitting || allowedTransitions.length === 0}
            onChange={(event) => setNextStatus(event.target.value as StudentStatus)}
            className={STATUS_INPUT_CLASS + " mt-1"}
          >
            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {STUDENT_STATUS_BADGES[status].label}{status === student.status ? " (actual)" : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="text-[12px] text-muted" htmlFor="student-status-date">
          Fecha efectiva
          <input
            id="student-status-date"
            type="date"
            required
            value={effectiveDate}
            disabled={isSubmitting}
            onChange={(event) => setEffectiveDate(event.target.value)}
            className={STATUS_INPUT_CLASS + " mt-1"}
          />
        </label>

        <label className="text-[12px] text-muted" htmlFor="student-status-reason">
          Motivo
          <textarea
            id="student-status-reason"
            aria-invalid={reasonInvalid}
            aria-describedby={reasonInvalid ? "student-change-error" : undefined}
            rows={2}
            required
            maxLength={500}
            value={reason}
            disabled={isSubmitting}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Describe la justificación del cambio de estado..."
            className={STATUS_INPUT_CLASS + " mt-1"}
          />
        </label>

        <button
          type="submit"
          disabled={isSubmitting || !hasStatusChange}
          className="rounded-control bg-primary px-3 py-2 text-[13px] font-medium text-on-primary transition-opacity duration-150 ease-out enabled:hover:opacity-90 enabled:active:opacity-80 disabled:opacity-50 motion-reduce:transition-none"
        >
          {isSubmitting ? "Guardando..." : "Guardar estado"}
        </button>
      </form>
    </div>
  );
}
