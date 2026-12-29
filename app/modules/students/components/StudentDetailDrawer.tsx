import { InitialsBadge } from "./InitialsBadge";
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router";
import {
  ArrowLeftRight,
  ChevronRight,
  FilePlus2,
  HeartPulse,
  History,
  PencilLine,
  Sprout,
  X,
} from "lucide-react";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import { currentPeriod, loadPeriods, notifyDataChanged } from "~/shell/data";
import { ErrorState, Skeleton } from "~/shared/ui/primitives";
import { duration, easeOut } from "~/shared/motion";
import {
  STUDENT_STATUS_BADGES,
  statusOptions,
} from "../constants/status";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { usePrograms } from "../hooks/usePrograms";
import { studentService } from "../services/studentService";
import type { Student } from "../types/student.types";
import { errorText } from "../utils/errors";
import { StudentRiskSection } from "~/modules/risk/components/StudentRiskSection";
import {
  formatCalendarDate,
  formatDateTime,
} from "../utils/format";
import { StudentEditForm } from "./StudentEditForm";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { StudentStatusForm } from "./StudentStatusForm";
import { AcademicResultsSection } from "~/modules/academic-results/components/AcademicResultsSection";
import { StudentEvidencesSection } from "~/modules/evidences/components/StudentEvidencesSection";
import { TrackingRecordModal, type TrackingSection } from "~/modules/follow-ups/components/TrackingRecordModal";
import { StudentHistoryModal, visibleHistories } from "~/modules/student-history/components/StudentHistoryModal";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";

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
export function StudentDetailDrawer({
  isOpen,
  studentId,
  initial,
  institutionName,
  canManage,
  onClose,
  onUpdated,
}: StudentDetailDrawerProps) {
  const isDesktop = useIsDesktop();
  const [busy, setBusy] = useState(false);

  return (
    <Drawer
      side={isDesktop ? "right" : "bottom"}
      open={isOpen}
      dismissible={!busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DrawerBackdrop className="modal-backdrop" />
      <DrawerContent
        initialFocus="content"
        className={
          isDesktop
            ? "flex h-dvh max-h-dvh w-[600px] max-w-full flex-col gap-0 overflow-hidden rounded-l-[24px] border border-line bg-surface p-0 text-ink shadow-[var(--shadow-float)]"
            : "flex max-h-[92dvh] w-full max-w-none flex-col gap-0 overflow-hidden rounded-t-[28px] border-0 bg-surface p-0 text-ink shadow-[var(--shadow-float)] sm:max-w-2xl"
        }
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

function StudentDetail({
  studentId,
  initial,
  institutionName,
  canManage,
  busy,
  setBusy,
  onUpdated,
}: {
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
      (fresh) => {
        if (!controller.signal.aborted) setStudent(fresh);
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setLoadError(
            errorText(error, "No se pudo cargar la ficha del estudiante."),
          );
      },
    );
    return () => controller.abort();
  }, [studentId, attempt]);

  if (!student) {
    return (
      <div className="grid gap-4 px-5 pt-5 pb-8">
        <DrawerTitle className="sr-only">Ficha del estudiante</DrawerTitle>
        <div className="flex justify-end">
          <DrawerClose
            type="button"
            aria-label="Cerrar ficha"
            className="student-detail-close grid size-11 place-items-center rounded-full bg-primary-soft text-muted hover:text-ink"
          >
            <X size={18} aria-hidden />
          </DrawerClose>
        </div>
        {loadError ? (
          <ErrorState
            message={loadError}
            onRetry={() => setAttempt((value) => value + 1)}
          />
        ) : (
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
    <LoadedDetail
      student={student}
      mode={mode === "edit" && !writable ? "view" : mode}
      setMode={setMode}
      institutionName={institutionName(student.iesId)}
      canManage={writable}
      busy={busy}
      setBusy={setBusy}
      onSaved={(updated) => {
        setStudent(updated);
        setMode("view");
        notifyDataChanged();
        onUpdated(updated);
      }}
    />
  );
}

const sectionTitle =
  "font-display text-[17px] leading-tight font-bold text-ink";

/** Two actions side by side; the tighter spacing keeps the longest label on one line. */
const actionPair = "grid gap-2 [&_.list-row]:gap-2.5 [&_.list-row]:pr-3";

function LoadedDetail({
  student,
  mode,
  setMode,
  institutionName,
  canManage,
  busy,
  setBusy,
  onSaved,
}: {
  student: Student;
  mode: Mode;
  setMode: (mode: Mode) => void;
  institutionName: string;
  canManage: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onSaved: (student: Student) => void;
}) {
  // The section stays set while the modal closes, so its title does not change during the exit animation.
  const [section, setSection] = useState<TrackingSection>("academic");
  const [recordOpen, setRecordOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const openSection = (next: TrackingSection) => {
    setSection(next);
    setRecordOpen(true);
  };
  const me = useUsuario();
  const canSeeHistory = visibleHistories(me).length > 0;
  // The operator fills the record and the Administrator reviews it; supervisors consult results and risk directly.
  const canOpenRecord = !!me &&
    (["ficha:registrar", "ficha:revisar"] as const).some((permiso) => me.permisos.includes(permiso));
  const canSeeWellbeing = canOpenRecord && me.permisos.includes("bienestar:ver");
  const canOpenPlans = puedeNavegar(me, "/plan-condonacion");
  const { programName } = usePrograms(student.iesId);
  const [period, setPeriod] = useState("…");
  useEffect(() => {
    let active = true;
    loadPeriods().then(
      (periods) => {
        if (active) setPeriod(currentPeriod(periods)?.code ?? "—");
      },
      () => {
        if (active) setPeriod("—");
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const transitions = statusOptions(student, me);
  const title =
    mode === "edit"
      ? "Editar datos personales"
      : mode === "status"
        ? "Cambiar estado"
        : null;

  return (
    <>
      <div className="flex min-h-[65px] shrink-0 items-center justify-between border-b border-line px-4 sm:px-[22px]">
        <DrawerTitle className="font-display text-xl font-bold">
          Ficha del estudiante
        </DrawerTitle>
        <DrawerClose
          type="button"
          disabled={busy}
          aria-label="Cerrar ficha"
          className="student-detail-close grid size-11 place-items-center rounded-[10px] border border-line text-muted hover:bg-surface-2"
        >
          <X size={16} aria-hidden />
        </DrawerClose>
      </div>
      <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(24px+var(--safe-bottom))] sm:px-[22px]">
        <div className="mb-3.75 flex flex-wrap items-center gap-3.5">
          <InitialsBadge name={student.fullName} tone={STUDENT_STATUS_BADGES[student.status].variant} />
          <div className="min-w-[145px] flex-1 [overflow-wrap:anywhere]">
            <h3 className="font-display text-lg leading-tight font-bold">
              {student.fullName}
            </h3>
            <DrawerDescription className="mt-1 text-[13px] text-muted">
              {institutionName || "IES no disponible"}
            </DrawerDescription>
          </div>
          <StudentStatusBadge status={student.status} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mode}
            initial={{ opacity: 0, x: mode === "view" ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.standard, ease: easeOut }}
            className="grid min-w-0 grid-cols-1 gap-3.5"
          >
            {title && (
              <h3 className="text-[18px] font-bold text-ink">{title}</h3>
            )}

            {mode === "view" && (
              <>
                <dl className="grid grid-cols-3 divide-x divide-line rounded-[14px] border border-line bg-surface-2 py-3.5">
                  {[
                    ["Convocatoria", student.cohortYear],
                    ["Semestre actual", `${student.currentSemester}.º`],
                    ["Periodo", period],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex min-w-0 flex-col justify-between px-2 [overflow-wrap:anywhere] @min-[440px]:px-4"
                    >
                      <dt className="text-xs font-medium text-muted">
                        {label}
                      </dt>
                      <dd className="mt-1 text-lg leading-tight font-semibold">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {(canManage || transitions.length > 0) && (
                  <div className="list-group">
                    {canManage && <ActionRow
                      icon={<PencilLine size={20} aria-hidden />}
                      label="Editar datos personales"
                      onClick={() => setMode("edit")}
                    />}
                    {transitions.length > 0 && (
                      <ActionRow
                        icon={<ArrowLeftRight size={20} aria-hidden />}
                        label={student.status === "WITHDRAWN" ? "Revertir pérdida del beneficio" : "Cambiar estado"}
                        onClick={() => setMode("status")}
                      />
                    )}
                  </div>
                )}
                {canOpenRecord && (
                  <div className={`${actionPair} ${canSeeWellbeing ? "@min-[460px]:grid-cols-2" : ""}`}>
                    <div className="list-group">
                      <ActionRow
                        icon={<FilePlus2 size={20} aria-hidden />}
                        label="Ficha de seguimiento"
                        onClick={() => openSection("academic")}
                      />
                    </div>
                    {canSeeWellbeing && (
                      <div className="list-group">
                        <ActionRow
                          icon={<HeartPulse size={20} aria-hidden />}
                          label="Proyecto de vida"
                          onClick={() => openSection("wellbeing")}
                        />
                      </div>
                    )}
                  </div>
                )}
                {(canOpenPlans || canSeeHistory) && (
                  <div className={`${actionPair} ${canOpenPlans && canSeeHistory ? "@min-[460px]:grid-cols-2" : ""}`}>
                    {canOpenPlans && (
                      <div className="list-group">
                        <Link
                          to={`/plan-condonacion?beneficiaryId=${encodeURIComponent(student.id)}&q=${encodeURIComponent(student.documentNumber)}`}
                          className="list-row press min-h-11 text-[16px] font-medium text-ink"
                        >
                          <span className="text-secondary"><Sprout size={20} aria-hidden /></span>
                          <span className="min-w-0 flex-1">Planes de condonación</span>
                          <ChevronRight size={18} aria-hidden className="text-faint" />
                        </Link>
                      </div>
                    )}
                    {canSeeHistory && (
                      <div className="list-group">
                        <ActionRow
                          icon={<History size={20} aria-hidden />}
                          label="Historial de cambios"
                          onClick={() => setHistoryOpen(true)}
                        />
                      </div>
                    )}
                  </div>
                )}
                <AcademicResultsSection
                  beneficiaryId={student.id}
                  titleClassName={sectionTitle}
                />
                <StudentEvidencesSection
                  beneficiaryId={student.id}
                  titleClassName={sectionTitle}
                />
                <StudentRiskSection student={student} titleClassName={sectionTitle} />
                <DetailGroup
                  title="Datos personales"
                  rows={[
                    ["Documento", student.documentNumber],
                    ["Correo electrónico", student.email],
                    ["Teléfono", student.phone],
                    ["Colegio de procedencia", student.originSchool],
                  ]}
                />
                <DetailGroup
                  title="Información académica"
                  rows={[
                    ["Institución (IES)", institutionName],
                    ["Programa académico", programName(student.programId)],
                    [
                      "Fecha de ingreso",
                      formatCalendarDate(student.admissionDate, "long"),
                    ],
                  ]}
                />
                <DetailGroup
                  title="Registro"
                  rows={[
                    ["Registrado", formatDateTime(student.createdAt)],
                    ["Última actualización", formatDateTime(student.updatedAt)],
                  ]}
                />
              </>
            )}

            {mode === "edit" && (
              <StudentEditForm
                student={student}
                onSaved={onSaved}
                onCancel={() => setMode("view")}
                onBusyChange={setBusy}
              />
            )}
            {mode === "status" && (
              <StudentStatusForm allowed={transitions}
                student={student}
                onSaved={onSaved}
                onCancel={() => setMode("view")}
                onBusyChange={setBusy}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <TrackingRecordModal
        isOpen={recordOpen}
        onClose={() => setRecordOpen(false)}
        section={section}
        beneficiary={student}
        institutionName={institutionName}
        programName={programName(student.programId)}
      />
      <StudentHistoryModal isOpen={historyOpen} onClose={() => setHistoryOpen(false)} student={student} />
    </>
  );
}

function ActionRow({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="list-row press text-[16px] font-medium text-ink"
    >
      <span className="text-secondary">{icon}</span>
      <span className="min-w-0 flex-1">{label}</span>
      <ChevronRight size={18} aria-hidden className="text-faint" />
    </button>
  );
}

function DetailGroup({
  title,
  rows,
}: {
  title: string;
  rows: Array<[string, string]>;
}) {
  return (
    <section aria-label={title} className="border-t border-line pt-4">
      <h3 className={sectionTitle}>{title}</h3>
      <dl className="mt-2 grid gap-x-5 gap-y-3 @min-[440px]:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-sm font-medium [overflow-wrap:anywhere]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
