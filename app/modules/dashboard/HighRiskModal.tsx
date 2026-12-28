import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { riskService, type StudentRisk } from "~/modules/risk/services/riskService";
import { TREND_LABELS } from "~/modules/risk/utils/risk";
import { usePrograms } from "~/modules/students/hooks/usePrograms";
import { Modal } from "~/shared/components/Modal";
import { PRIORITY_LIST_PATH } from "./PriorityCases";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";

/** Students shown at once; the follow-up view has the rest. */
const SHOWN = 20;

interface Loaded { students: StudentRisk[]; total: number }

/** "Estudiantes en riesgo alto" of Inicio: the active students of the user scope at high overall risk in the period. */
export function HighRiskModal({ periodId, onClose }: { periodId: string; onClose: () => void }) {
  const me = useUsuario();
  const navigate = useNavigate();
  const { programName } = usePrograms(me?.alcance.tipo === "IES" ? me.alcance.iesId ?? "" : "");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    riskService.pageByLevel({ periodId, level: "HIGH", page: 1, limit: SHOWN }, controller.signal).then(
      ({ data, meta }) => { if (!controller.signal.aborted) setLoaded({ students: data, total: meta.total }); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "No se pudieron cargar los estudiantes en riesgo alto.");
      },
    );
    return () => controller.abort();
  }, [periodId, attempt]);

  const total = loaded?.total ?? 0;

  return (
    <Modal isOpen onClose={onClose} size="2xl" fixedHeader bodyClassName="bg-surface" title="Estudiantes en riesgo alto"
      description={loaded ? `${total} estudiante${total === 1 ? " activo" : "s activos"} con riesgo general alto en el periodo.` : undefined}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
        {puedeNavegar(me, "/beneficiarios") && <Button onClick={() => navigate(PRIORITY_LIST_PATH)}>Revisar beneficiarios</Button>}
      </>}>
      {/* Only the list scrolls: the title bar and the footer stay in place. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
        {error ? (
          <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
        ) : !loaded ? (
          <div role="status" aria-label="Cargando estudiantes" className="grid gap-2">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        ) : loaded.students.length === 0 ? (
          <EmptyState title="No hay estudiantes en riesgo alto" description="Cuando una evaluación indique riesgo alto, el estudiante aparecerá aquí." />
        ) : (
          <ul className="grid gap-2">
            {loaded.students.map((student) => (
              <li key={student.beneficiaryId} className="rounded-[12px] border border-line bg-surface-2 px-4 py-3">
                <p className="text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">{student.studentName}</p>
                <p className="mt-0.5 text-[13px] text-muted [overflow-wrap:anywhere]">
                  {student.iesName} · {programName(student.programId)}
                </p>
                <p className="mt-0.5 text-[13px] text-muted">
                  Semestre {student.currentSemester}.º
                  {student.trend ? ` · Tendencia: ${TREND_LABELS[student.trend].toLowerCase()}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
