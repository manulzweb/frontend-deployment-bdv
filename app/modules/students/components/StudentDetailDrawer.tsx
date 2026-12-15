import { X } from "lucide-react";
import { RiskBadge } from "./RiskBadge";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { formatCalendarDate, getInitials } from "../utils/format";
import type { Student } from "../types/student.types";

interface StudentDetailDrawerProps {
  student: Student | null;
  institutionName: string | undefined;
  onClose: () => void;
}

const sectionTitle = "font-display text-[15px] font-semibold text-ink";

export function StudentDetailDrawer({ student, institutionName, onClose }: StudentDetailDrawerProps) {
  useEscapeKey(student !== null, onClose);
  if (!student) return null;

  const dimensions = [
    { label: "Académico", level: student.risk?.academic },
    { label: "Bienestar", level: student.risk?.wellbeing },
    { label: "Proyecto de vida", level: student.risk?.lifeProject },
    { label: "Condonación", level: student.risk?.forgiveness },
  ];

  const details = [
    { label: "Documento", value: student.documentNumber },
    { label: "Semestre actual", value: `${student.currentSemester}.º` },
    { label: "Correo", value: student.email },
    { label: "Teléfono", value: student.phone },
    { label: "Fecha de ingreso", value: formatCalendarDate(student.admissionDate) },
    { label: "Año de convocatoria", value: String(student.cohortYear) },
    { label: "Colegio de origen", value: student.originSchool },
    // TODO: show the program name once the backend exposes the programs of an IES (HU-02).
    { label: "Programa (id)", value: student.programId },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[390px] max-w-full flex-col overflow-y-auto bg-surface"
      >
        <div className="border-b-[3px] border-brand-green bg-brand-blue px-5 pt-4 pb-[18px] text-white">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-[0.06em] text-white/75">DETALLE DEL BENEFICIARIO</span>
            <button type="button" aria-label="Cerrar" onClick={onClose} className="grid size-8 place-items-center text-white">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <span className="grid size-[46px] flex-none place-items-center rounded-full border-2 border-white bg-brand-green text-base font-bold">
              {getInitials(student.fullName)}
            </span>
            <div>
              <h2 id="student-drawer-title" className="text-[22px] text-white">{student.fullName}</h2>
              <p className="text-[13px] text-white/75">{institutionName ?? student.iesId}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3.5 px-5 pt-4 pb-5 text-ink">
          <div className="flex items-center justify-between">
            <span className={sectionTitle}>Estado</span>
            <StudentStatusBadge status={student.status} />
          </div>

          <div className="flex items-center justify-between">
            <span className={sectionTitle}>Riesgo general</span>
            <RiskBadge level={student.risk?.overall} />
          </div>

          <div className="flex flex-col gap-2 rounded-[10px] bg-canvas px-3.5 py-3">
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
                <dt className="text-[10px] text-muted">{d.label}</dt>
                <dd className="break-words text-[13px]">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>
    </div>
  );
}
