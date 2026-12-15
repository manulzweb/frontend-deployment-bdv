import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { RiskBadge } from "./RiskBadge";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle } from "@ui-sdk/react/drawer";
import {
  STUDENT_STATUS_BADGES,
  STUDENT_STATUS_TRANSITIONS,
} from "../constants/status";
import { programService } from "~/modules/programs/services/programService";
import { studentService } from "../services/studentService";
import { formatCalendarDate, getInitials } from "../utils/format";
import type { Student, StudentStatus } from "../types/student.types";

interface StudentDetailDrawerProps {
  isOpen: boolean;
  student: Student | null;
  institutionName: string | undefined;
  onClose: () => void;
  onUpdated?: (student: Student) => void;
}

const sectionTitle = "font-display text-[15px] font-semibold text-ink";
const INPUT_CLASS =
  "w-full rounded-control border border-muted bg-canvas px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary disabled:opacity-50";

function todayInBogota(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function StudentDetailDrawer({
  isOpen,
  student,
  institutionName,
  onClose,
  onUpdated,
}: StudentDetailDrawerProps) {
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
      <DrawerContent data-drawer-no-drag="" className="h-dvh max-h-dvh w-[390px] max-w-full gap-0 overflow-y-auto rounded-none border-0 bg-surface p-0 text-ink motion-reduce:[translate:none]! motion-reduce:opacity-100!">
        {student && (
          <StudentDetail
            key={student.id}
            student={student}
            institutionName={institutionName}
            onUpdated={onUpdated}
            isSubmitting={isSubmitting}
            setIsSubmitting={setIsSubmitting}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}

function StudentDetail({ student, institutionName, onUpdated, isSubmitting, setIsSubmitting }: {
  student: Student;
  institutionName?: string;
  onUpdated?: (student: Student) => void;
  isSubmitting: boolean;
  setIsSubmitting: (busy: boolean) => void;
}) {
  const [nextStatus, setNextStatus] = useState<StudentStatus | "">("");
  const [reason, setReason] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(todayInBogota);
  const [reasonInvalid, setReasonInvalid] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [programName, setProgramName] = useState<string | null>(null);

  const studentId = student.id;
  const studentStatus = student.status;
  const programId = student.programId;

  // The beneficiary carries only the program id: show its name, never the id.
  useEffect(() => {
    setProgramName(null);
    if (!programId) { setProgramName("Programa no disponible"); return; }
    let active = true;
    programService.getById(programId).then(
      (program) => { if (active) setProgramName(program.name); },
      () => { if (active) setProgramName("Programa no disponible"); },
    );
    return () => { active = false; };
  }, [programId]);

  useEffect(() => {
    setFeedbackMessage(null);
  }, [studentId]);

  useEffect(() => {
    if (!studentStatus) return;
    const allowed = STUDENT_STATUS_TRANSITIONS[studentStatus];
    setNextStatus(allowed[0] ?? "");
    setReason("");
    setReasonInvalid(false);
    setErrorMessage(null);
  }, [studentId, studentStatus]);

  const allowedTransitions = STUDENT_STATUS_TRANSITIONS[student.status];

  const handleStatusSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!nextStatus) return;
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

  const dimensions = [
    { label: "Académico", level: student.risk?.academic },
    { label: "Bienestar", level: student.risk?.wellbeing },
    { label: "Proyecto de vida", level: student.risk?.lifeProject },
    { label: "Condonación", level: student.risk?.forgiveness },
  ];

  const details = [
    { label: "Documento", value: student.documentNumber },
    { label: "Programa", value: programName ?? "Cargando…" },
    { label: "Semestre actual", value: `${student.currentSemester}.º` },
    { label: "Correo", value: student.email },
    { label: "Teléfono", value: student.phone },
    { label: "Fecha de ingreso", value: formatCalendarDate(student.admissionDate) },
    { label: "Año de convocatoria", value: String(student.cohortYear) },
    { label: "Colegio de origen", value: student.originSchool },
  ];

  return (
    <>
      <div className="border-b-[3px] border-brand-green bg-brand-blue px-5 pt-4 pb-[18px] text-white">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold tracking-[0.06em] text-white/75">DETALLE DEL BENEFICIARIO</span>
          <DrawerClose type="button" disabled={isSubmitting} aria-label="Cerrar" className="grid size-8 place-items-center border-0 bg-transparent p-0 text-white hover:bg-transparent focus-visible:outline-white">
            <X size={16} aria-hidden="true" />
          </DrawerClose>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span className="grid size-[46px] flex-none place-items-center rounded-full border-2 border-white bg-brand-green text-xl font-bold">
            {getInitials(student.fullName)}
          </span>
          <div>
            <DrawerTitle className="text-[22px] text-white">{student.fullName}</DrawerTitle>
            <p className="text-[13px] text-white/75">{institutionName ?? "IES no disponible"}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3.5 px-5 pt-4 pb-5 text-ink">
        <div className="flex items-center justify-between [&>span.rounded-full]:text-ink">
          <span className={sectionTitle}>Estado</span>
          <StudentStatusBadge status={student.status} />
        </div>

        <div className="flex items-center justify-between">
          <span className={sectionTitle}>Riesgo general</span>
          <RiskBadge level={student.risk?.overall} />
        </div>

        <div className="flex flex-col gap-2 rounded-control bg-canvas px-3.5 py-3">
          <p className="font-display text-sm font-semibold">Nivel por dimensión</p>
          {dimensions.map((d) => (
            <div key={d.label} className="flex items-center justify-between text-[13px]">
              <span>{d.label}</span>
              <RiskBadge level={d.level} />
            </div>
          ))}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          {details.map((d) => (
            <div key={d.label} className="min-w-0">
              <dt className="text-xs text-muted">{d.label}</dt>
              <dd className="break-words text-[13px]">{d.value}</dd>
            </div>
          ))}
        </dl>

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
          {allowedTransitions.length === 0 ? (
            <p className="text-[13px] text-muted">
              No hay cambios de estado disponibles para el estado actual.
            </p>
          ) : (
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
                  disabled={isSubmitting}
                  onChange={(event) =>
                    setNextStatus(event.target.value as StudentStatus)
                  }
                  className={INPUT_CLASS + " mt-1"}
                >
                  {allowedTransitions.map((status) => (
                    <option key={status} value={status}>
                      {STUDENT_STATUS_BADGES[status].label}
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
                  className={INPUT_CLASS + " mt-1"}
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
                  className={INPUT_CLASS + " mt-1"}
                />
              </label>

              <button
                type="submit"
                disabled={isSubmitting || !nextStatus}
                className="rounded-control bg-primary px-3 py-2 text-[13px] font-medium text-on-primary transition-opacity duration-150 ease-out enabled:hover:opacity-90 enabled:active:opacity-80 disabled:opacity-50 motion-reduce:transition-none"
              >
                {isSubmitting ? "Guardando..." : "Guardar estado"}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
