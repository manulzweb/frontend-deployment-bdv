import { useEffect, useState } from "react";
import { Award, RefreshCw } from "lucide-react";
import { esSupervisor, tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { Button, EmptyState, PageHeader, SegmentedControl, Surface } from "~/shared/ui/primitives";
import { loadPeriods } from "~/shell/data";
import { ExceptionsTrayView } from "../components/ExceptionsTrayView";
import { PromotionsEvaluationsView } from "../components/PromotionsEvaluationsView";
import { PromotionsHistoryView } from "../components/PromotionsHistoryView";

type PromotionsTab = "evaluations" | "exceptions" | "history";

export function PromotionsPage() {
  const user = useUsuario();
  const isStudent = user?.rol === "ESTUDIANTE";
  const isGlobal = user?.alcance.tipo === "GLOBAL";
  const canRunPromotion = !esSupervisor(user) && tienePermiso(user, "promocion:ejecutar");
  const canApproveException =
    user?.rol === "ADMIN" && tienePermiso(user, "promocion:aprobar-excepcion");

  const { institutions } = useInstitutions(!isStudent && isGlobal);

  const [tab, setTab] = useState<PromotionsTab>("evaluations");
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [selectedIesId, setSelectedIesId] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (isStudent) return;
    let active = true;
    loadPeriods()
      .then((list) => {
        if (!active) return;
        const sortedPeriods = [...list].sort((a, b) =>
          b.startDate.localeCompare(a.startDate),
        );
        setPeriods(sortedPeriods);
        const latestClosed = sortedPeriods.find((p) => p.status === "CLOSED");
        if (latestClosed) {
          setSelectedPeriodId((current) => current || latestClosed.id);
        }
      })
      .catch(() => {
        if (active) setPeriods([]);
      });
    return () => {
      active = false;
    };
  }, [isStudent]);

  const sortedInstitutions = [...institutions].sort((a, b) =>
    a.name.localeCompare(b.name, "es"),
  );

  const refresh = () => setRevision((v) => v + 1);

  if (isStudent) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Gestión académica"
          title="Promoción estudiantil"
          subtitle="Módulo disponible únicamente para personal institucional y de Secretaría."
        />
        <Surface className="p-6">
          <EmptyState
            icon={<Award size={26} aria-hidden />}
            title="Vista exclusiva del equipo académico"
            description="Consulta tu avance de semestre y estado de beca directamente desde tu panel de inicio."
          />
        </Surface>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Gestión académica"
        title="Promoción estudiantil"
        subtitle="Evalúa reglas de promoción al cierre de periodo, revisa excepciones y ejecuta el avance de semestre o egreso."
        actions={
          <Button variant="secondary" onClick={refresh}>
            <RefreshCw size={15} /> Actualizar
          </Button>
        }
      />

      <div className="max-w-xl">
        <SegmentedControl
          label="Secciones de promoción"
          value={tab}
          onChange={setTab}
          options={[
            { value: "evaluations", label: "Evaluación y ejecución" },
            { value: "exceptions", label: "Excepciones" },
            { value: "history", label: "Historial" },
          ]}
        />
      </div>

      {tab === "evaluations" && (
        <PromotionsEvaluationsView
          periods={periods}
          institutions={sortedInstitutions}
          showInstitutionFilter={isGlobal}
          canRunPromotion={canRunPromotion}
          selectedPeriodId={selectedPeriodId}
          onSelectedPeriodChange={setSelectedPeriodId}
          selectedIesId={selectedIesId}
          onSelectedIesChange={setSelectedIesId}
          revision={revision}
          onChanged={refresh}
        />
      )}

      {tab === "exceptions" && (
        <ExceptionsTrayView
          periods={periods}
          institutions={sortedInstitutions}
          showInstitutionFilter={isGlobal}
          canApproveException={canApproveException}
          selectedPeriodId={selectedPeriodId}
          onSelectedPeriodChange={setSelectedPeriodId}
          selectedIesId={selectedIesId}
          onSelectedIesChange={setSelectedIesId}
          revision={revision}
          onChanged={refresh}
        />
      )}

      {tab === "history" && (
        <PromotionsHistoryView
          periods={periods}
          institutions={sortedInstitutions}
          showInstitutionFilter={isGlobal}
          isStudentView={false}
          selectedPeriodId={selectedPeriodId}
          onSelectedPeriodChange={setSelectedPeriodId}
          selectedIesId={selectedIesId}
          onSelectedIesChange={setSelectedIesId}
          revision={revision}
          onChanged={refresh}
        />
      )}
    </div>
  );
}
