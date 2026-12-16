import { Drawer, DrawerBackdrop, DrawerContent } from "@ui-sdk/react/drawer";
import { todayInBogota } from "~/modules/follow-ups/utils/followUpPreview";
import { DETAIL_DRAWER_CONTENT_CLASS, STATUS_INPUT_CLASS, StudentDetailSummary } from "./StudentDetailSummary";
import { STUDENT_STATUS_BADGES } from "../constants/status";
import type { Student } from "../types/student.types";

interface StudentDetailDrawerProps {
  isOpen: boolean;
  student: Student | null;
  institutionName: string | undefined;
  onClose: () => void;
}

/**
 * Detail drawer of the "Estudiantes" screen. The "Cambiar estado" form is shown read-only, with
 * no save button: status changes are made from "Beneficiarios" (`BeneficiaryDetailDrawer`).
 */
export function StudentDetailDrawer({ isOpen, student, institutionName, onClose }: StudentDetailDrawerProps) {
  return (
    <Drawer
      side="right"
      open={isOpen}
      physics={{ response: isOpen ? 0.13 : 0.09, dampingRatio: 1 }}
      onOpenChange={(open) => { if (!open) onClose(); }}
    >
      <DrawerBackdrop className="bg-black/35 motion-reduce:opacity-100!" />
      <DrawerContent data-drawer-no-drag="" className={DETAIL_DRAWER_CONTENT_CLASS}>
        {student && (
          <StudentDetailSummary key={student.id} student={student} institutionName={institutionName}>
            <ReadOnlyStatusForm student={student} />
          </StudentDetailSummary>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function ReadOnlyStatusForm({ student }: { student: Student }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-control border border-line bg-canvas px-3.5 py-3">
      <p className="font-display text-sm font-semibold">Estado</p>
      <fieldset disabled className="flex flex-col gap-2.5">
        <label className="text-[12px] text-muted" htmlFor="student-readonly-next-status">
          Estado actual
          <input id="student-readonly-next-status" defaultValue={student.status} className={STATUS_INPUT_CLASS + " mt-1"}/>
        </label>

        <label className="text-[12px] text-muted" htmlFor="student-readonly-status-date">
          Fecha actual
          <input id="student-readonly-status-date" type="date" defaultValue={todayInBogota()} className={STATUS_INPUT_CLASS + " mt-1"} />
        </label>

        <label className="text-[12px] text-muted" htmlFor="student-readonly-status-reason">
          Motivo
          <textarea
            id="student-readonly-status-reason"
            rows={2}
            placeholder="Describe la justificación del cambio de estado..."
            className={STATUS_INPUT_CLASS + " mt-1"}
          />
        </label>
      </fieldset>
    </div>
  );
}
