import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { DrawerClose, DrawerTitle } from "@ui-sdk/react/drawer";
import { RiskBadge } from "./RiskBadge";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { programService } from "~/modules/programs/services/programService";
import { formatCalendarDate, getInitials } from "../utils/format";
import type { Student } from "../types/student.types";

/** Drawer content class shared by the student and beneficiary detail drawers. */
export const DETAIL_DRAWER_CONTENT_CLASS =
  "h-dvh max-h-dvh w-[390px] max-w-full gap-0 overflow-y-auto rounded-none border-0 bg-surface p-0 text-ink motion-reduce:[translate:none]! motion-reduce:opacity-100!";

/** Input class of the "Cambiar estado" form in both drawers. */
export const STATUS_INPUT_CLASS =
  "w-full rounded-control border border-muted bg-canvas px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary disabled:opacity-50";

const sectionTitle = "font-display text-[15px] font-semibold text-ink";

interface StudentDetailSummaryProps {
  student: Student;
  institutionName?: string;
  closeDisabled?: boolean;
  /** Rendered after the details, e.g. the "Cambiar estado" form. */
  children?: ReactNode;
}

/** Read-only header, status, risk and personal data of a student, rendered inside a detail drawer. */
export function StudentDetailSummary({ student, institutionName, closeDisabled = false, children }: StudentDetailSummaryProps) {
  const [programName, setProgramName] = useState<string | null>(null);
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
          <DrawerClose type="button" disabled={closeDisabled} aria-label="Cerrar" className="grid size-8 place-items-center border-0 bg-transparent p-0 text-white hover:bg-transparent focus-visible:outline-white">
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

        {children}
      </div>
    </>
  );
}
