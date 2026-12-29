import { useRemembered } from "~/shared/useRemembered";
import { useEffect, useState } from "react";
import type { Usuario } from "~/features/auth/schemas";
import { useUsuario } from "~/features/auth/session";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { Modal } from "~/shared/components/Modal";
import { SegmentedControl } from "~/shared/ui/primitives";
import { loadPeriods } from "~/shell/data";
import { GradeHistory } from "./GradeHistory";
import { RiskHistory } from "./RiskHistory";
import { WellbeingHistory } from "./WellbeingHistory";

type HistoryKind = "grades" | "risk" | "wellbeing";
const LABELS: Record<HistoryKind, string> = { grades: "Notas", risk: "Riesgo", wellbeing: "Bienestar" };

/** The histories a user may read, with the permissions the API asks for on each one. */
export function visibleHistories(user: Pick<Usuario, "permisos"> | null): HistoryKind[] {
  const has = (...permisos: Usuario["permisos"]) => permisos.some((permiso) => user?.permisos.includes(permiso));
  return [
    ...(has("ficha:registrar", "ficha:revisar", "reportes:ver") ? ["grades" as const] : []),
    ...(has("reportes:ver") ? ["risk" as const] : []),
    // The Supervisor sees the risk level of wellbeing, never the indicators.
    ...(has("bienestar:ver") ? ["wellbeing" as const] : []),
  ];
}

/** Changes of grades, risk and wellbeing of a student, one tab each. */
export function StudentHistoryModal({ isOpen, onClose, student }: {
  isOpen: boolean; onClose: () => void; student: { id: string; fullName: string };
}) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Historial de cambios" description={student.fullName} size="2xl" fixedHeader fixedHeight
      bodyClassName="flex min-h-0 flex-1 flex-col bg-surface sm:rounded-b-panel">
      <Histories studentId={student.id} />
    </Modal>
  );
}

/** Mounted only while the modal is open, so it always opens on fresh data. */
function Histories({ studentId }: { studentId: string }) {
  const kinds = visibleHistories(useUsuario());
  const [kind, setKind] = useRemembered<HistoryKind>(`history:${studentId}/tab`, kinds[0] ?? "grades");
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  useEffect(() => {
    let active = true;
    // Without the periods the lists still work: only their filter and codes are missing.
    loadPeriods().then((list) => { if (active) setPeriods(list); }, () => undefined);
    return () => { active = false; };
  }, []);

  return (
    <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
      {kinds.length > 1 && (
        <SegmentedControl label="Historial" value={kind} onChange={setKind} options={kinds.map((value) => ({ value, label: LABELS[value] }))} />
      )}
      {kind === "grades" && <GradeHistory studentId={studentId} />}
      {kind === "risk" && <RiskHistory studentId={studentId} periods={periods} />}
      {kind === "wellbeing" && <WellbeingHistory studentId={studentId} periods={periods} />}
    </div>
  );
}
