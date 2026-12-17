import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeftRight, ChevronRight, PencilLine, X } from "lucide-react";
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@ui-sdk/react/drawer";
import { notifyDataChanged } from "~/shell/data";
import { Avatar, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { duration, easeOut } from "~/shared/motion";
import { STUDENT_STATUS_TRANSITIONS } from "../constants/status";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { usePrograms } from "../hooks/usePrograms";
import { studentService } from "../services/studentService";
import type { Student } from "../types/student.types";
import { errorText } from "../utils/errors";
import { formatCalendarDate, formatDateTime } from "../utils/format";
import { StudentEditForm } from "./StudentEditForm";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { StudentStatusForm } from "./StudentStatusForm";

interface StudentDetailDrawerProps {
  isOpen: boolean;
  /** Beneficiary to show (from `?ver=`); it stays set while the panel animates out. */
  studentId: string | null;
  /** The row already on screen, shown at once while the fresh copy arrives. */
  initial?: Student;
  institutionName: (iesId: string) => string;
  /** Write actions need the "estudiantes:gestionar" permission. */
  canManage: boolean;
  onClose: () => void;
  onUpdated: (student: Student) => void;
}

/**
 * Student file: a side panel on desktop and a native-feeling sheet on phones.
 * Reading comes first; editing and status changes open in place (progressive disclosure).
 */
export function StudentDetailDrawer({ isOpen, studentId, initial, institutionName, canManage, onClose, onUpdated }: StudentDetailDrawerProps) {
  const isDesktop = useIsDesktop();
  const [busy, setBusy] = useState(false);

  return (
    <Drawer
      side={isDesktop ? "right" : "bottom"}
      open={isOpen}
      dismissible={!busy}
      onOpenChange={(open) => { if (!open && !busy) onClose(); }}
    >
      <DrawerBackdrop className="bg-black/30" />
      <DrawerContent
        initialFocus="content"
        className={isDesktop
          ? "flex h-dvh max-h-dvh w-[460px] max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 border-l border-line bg-canvas p-0 text-ink shadow-[-12px_0_40px_rgb(10_20_35/.12)]"
          : "flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-t-[28px] border-0 bg-canvas p-0 text-ink"}
        {...(isDesktop ? { "data-drawer-no-drag": "" } : {})}
      >
        {!isDesktop && <span aria-hidden className="sheet-grabber shrink-0" />}
        {studentId && (
          <StudentDetail
            key={studentId}
            studentId={studentId}
            initial={initial?.id === studentId ? initial : undefined}
            institutionName={institutionName}
            canManage={canManage}
            busy={busy}
            setBusy={setBusy}
            onUpdated={onUpdated}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}

type Mode = "view" | "edit" | "status";

function StudentDetail({ studentId, initial, institutionName, canManage, busy, setBusy, onUpdated }: {
  studentId: string;
  initial?: Student;
  institutionName: (iesId: string) => string;
  canManage: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onUpdated: (student: Student) => void;
}) {
  const [student, setStudent] = useState<Student | null>(initial ?? null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<Mode>("view");

  // Always read the current record: the row may be stale, or the link (`?ver=`) may point
  // to a student outside the page on screen.
  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    studentService.getById(studentId, controller.signal).then(
      (fresh) => { if (!controller.signal.aborted) setStudent(fresh); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(error, "No se pudo cargar la ficha del estudiante."));
      },
    );
    return () => controller.abort();
  }, [studentId, attempt]);

  if (!student) {
    return (
      <div className="grid gap-4 px-5 pt-5 pb-8">
        <DrawerTitle className="sr-only">Ficha del estudiante</DrawerTitle>
        <div className="flex justify-end">
          <DrawerClose type="button" aria-label="Cerrar ficha"
            className="grid size-11 place-items-center rounded-full bg-primary-soft text-muted hover:text-ink">
            <X size={18} aria-hidden />
          </DrawerClose>
        </div>
        {loadError
          ? <ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
          : (
            <div role="status" aria-label="Cargando ficha" className="grid gap-3">
              <Skeleton className="size-14 rounded-full" />
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-40 w-full" />
            </div>
          )}
      </div>
    );
  }

  return (
    <LoadedDetail student={student} mode={mode} setMode={setMode} institutionName={institutionName(student.iesId)}
      canManage={canManage} busy={busy} setBusy={setBusy}
      onSaved={(updated) => {
        setStudent(updated);
        setMode("view");
        notifyDataChanged();
        onUpdated(updated);
      }} />
  );
}

function LoadedDetail({ student, mode, setMode, institutionName, canManage, busy, setBusy, onSaved }: {
  student: Student;
  mode: Mode;
  setMode: (mode: Mode) => void;
  institutionName: string;
  canManage: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onSaved: (student: Student) => void;
}) {
  const { programName } = usePrograms(student.iesId);
  const transitions = STUDENT_STATUS_TRANSITIONS[student.status];
  const title = mode === "edit" ? "Editar datos personales" : mode === "status" ? "Cambiar estado" : null;

  return (
    <>
      <header className="flex shrink-0 items-start gap-3.5 px-5 pt-4 pb-4 lg:pt-6">
        <Avatar name={student.fullName} size={56} />
        <div className="min-w-0 flex-1 pt-0.5">
          <DrawerTitle className="text-[22px] leading-tight font-bold text-ink">{student.fullName}</DrawerTitle>
          <DrawerDescription className="mt-1 text-[14px] text-muted">{institutionName}</DrawerDescription>
          <div className="mt-2"><StudentStatusBadge status={student.status} /></div>
        </div>
        <DrawerClose type="button" disabled={busy} aria-label="Cerrar ficha"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-muted transition-colors hover:text-ink disabled:opacity-50">
          <X size={18} aria-hidden />
        </DrawerClose>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(24px+env(safe-area-inset-bottom))] sm:px-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={mode}
            initial={{ opacity: 0, x: mode === "view" ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.standard, ease: easeOut }}
            className="grid gap-6">
            {title && <h3 className="text-[20px] font-bold text-ink">{title}</h3>}

            {mode === "view" && (
              <>
                {canManage && (
                  <div className="list-group">
                    <ActionRow icon={<PencilLine size={20} aria-hidden />} label="Editar datos personales" onClick={() => setMode("edit")} />
                    {transitions.length > 0
                      ? <ActionRow icon={<ArrowLeftRight size={20} aria-hidden />} label="Cambiar estado" onClick={() => setMode("status")} />
                      : <p className="list-row text-[15px] text-muted">Este estado es definitivo: no admite más cambios.</p>}
                  </div>
                )}
                <DetailGroup title="Datos personales" rows={[
                  ["Documento", student.documentNumber],
                  ["Correo electrónico", student.email],
                  ["Teléfono", student.phone],
                  ["Colegio de procedencia", student.originSchool],
                ]} />
                <DetailGroup title="Información académica" rows={[
                  ["Institución (IES)", institutionName],
                  ["Programa", programName(student.programId)],
                  ["Semestre actual", `${student.currentSemester}.º`],
                  ["Fecha de ingreso", formatCalendarDate(student.admissionDate)],
                  ["Convocatoria", String(student.cohortYear)],
                ]} />
                <DetailGroup title="Registro" rows={[
                  ["Registrado", formatDateTime(student.createdAt)],
                  ["Última actualización", formatDateTime(student.updatedAt)],
                ]} />
              </>
            )}

            {mode === "edit" && (
              <StudentEditForm student={student} onSaved={onSaved} onCancel={() => setMode("view")} onBusyChange={setBusy} />
            )}
            {mode === "status" && (
              <StudentStatusForm student={student} onSaved={onSaved} onCancel={() => setMode("view")} onBusyChange={setBusy} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  );
}

function ActionRow({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="list-row press text-[16px] font-medium text-ink">
      <span className="text-secondary">{icon}</span>
      <span className="min-w-0 flex-1">{label}</span>
      <ChevronRight size={18} aria-hidden className="text-faint" />
    </button>
  );
}

function DetailGroup({ title, rows }: { title: string; rows: Array<[string, string]> }) {
  return (
    <section aria-label={title}>
      <h3 className="section-label">{title}</h3>
      <dl className="list-group">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
            <dt className="shrink-0 text-[14px] text-muted">{label}</dt>
            <dd className="min-w-0 text-[16px] break-words text-ink sm:text-right">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
