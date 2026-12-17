import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeftRight, ChevronRight, FilePlus2, PencilLine, X } from "lucide-react";
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@ui-sdk/react/drawer";
import { notifyDataChanged } from "~/shell/data";
import { ErrorState, Skeleton } from "~/shared/ui/primitives";
import { duration, easeOut } from "~/shared/motion";
import { STUDENT_STATUS_TRANSITIONS } from "../constants/status";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { usePrograms } from "../hooks/usePrograms";
import { studentService } from "../services/studentService";
import type { Student } from "../types/student.types";
import { errorText } from "../utils/errors";
import { RiskBadge } from "./RiskBadge";
import { getInitials, formatCalendarDate, formatDateTime } from "../utils/format";
import { StudentEditForm } from "./StudentEditForm";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { StudentStatusForm } from "./StudentStatusForm";
import { FollowUpModal } from "~/modules/follow-ups/components/FollowUpModal";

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
          ? "flex h-dvh max-h-dvh w-[390px] max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 border-l border-line bg-surface p-0 text-ink shadow-[-12px_0_40px_rgb(10_20_35/.12)]"
          : "flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-t-[28px] border-0 bg-surface p-0 text-ink"}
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

  // A fresh response may have changed the status while an action was open.
  const writable = canManage && student.status === "ACTIVE";
  return (
    <LoadedDetail student={student} mode={writable ? mode : "view"} setMode={setMode} institutionName={institutionName(student.iesId)}
      canManage={writable} busy={busy} setBusy={setBusy}
      onSaved={(updated) => {
        setStudent(updated);
        setMode("view");
        notifyDataChanged();
        onUpdated(updated);
      }} />
  );
}

const sectionTitle = "font-display text-[15px] font-semibold text-ink";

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
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const { programName } = usePrograms(student.iesId);
  const dimensions = [
    { label: "Académico", level: student.risk?.academic },
    { label: "Bienestar", level: student.risk?.wellbeing },
    { label: "Proyecto de vida", level: student.risk?.lifeProject },
    { label: "Condonación", level: student.risk?.forgiveness },
  ];

  const transitions = STUDENT_STATUS_TRANSITIONS[student.status];
  const title = mode === "edit" ? "Editar datos personales" : mode === "status" ? "Cambiar estado" : null;

  return (
    <>
      <div className="shrink-0 border-b-[3px] border-brand-green bg-brand-blue px-5 pt-4 pb-[18px] text-white">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold tracking-[0.06em] text-white/75">DETALLE DEL BENEFICIARIO</span>
          <DrawerClose type="button" disabled={busy} aria-label="Cerrar" className="grid size-8 place-items-center border-0 bg-transparent p-0 text-white hover:bg-transparent focus-visible:outline-white">
            <X size={16} aria-hidden="true" />
          </DrawerClose>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span className="grid size-[46px] flex-none place-items-center rounded-full border-2 border-white bg-brand-green text-xl font-bold">
            {getInitials(student.fullName)}
          </span>
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <DrawerTitle className="text-[22px] leading-tight text-white">{student.fullName}</DrawerTitle>
            <DrawerDescription className="mt-1 text-[13px] text-white/75">{institutionName ?? "IES no disponible"}</DrawerDescription>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-4 px-4 pb-[calc(24px+env(safe-area-inset-bottom))] sm:px-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={mode}
            initial={{ opacity: 0, x: mode === "view" ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.standard, ease: easeOut }}
            className="grid min-w-0 grid-cols-1 gap-3.5">
            {title && <h3 className="text-[20px] font-bold text-ink">{title}</h3>}

            {mode === "view" && (
              <>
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
                {canManage && (
                  <div className="list-group">
                    <ActionRow icon={<PencilLine size={20} aria-hidden />} label="Editar datos personales" onClick={() => setMode("edit")} />
                    {transitions.length > 0
                      ? <ActionRow icon={<ArrowLeftRight size={20} aria-hidden />} label="Cambiar estado" onClick={() => setMode("status")} />
                      : <p className="list-row text-[15px] text-muted">Este estado es definitivo: no admite más cambios.</p>}
                    <ActionRow icon={<FilePlus2 size={20} aria-hidden />} label="Nuevo seguimiento individual" onClick={() => setFollowUpOpen(true)} />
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
      <FollowUpModal isOpen={followUpOpen} onClose={() => setFollowUpOpen(false)} student={student} institutionName={institutionName} />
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
      <h3 className={sectionTitle}>{title}</h3>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-[13px] [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
