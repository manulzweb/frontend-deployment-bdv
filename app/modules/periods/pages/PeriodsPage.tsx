import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { ExtendDeadlineModal } from "../components/ExtendDeadlineModal";
import { PeriodFormModal } from "../components/PeriodFormModal";
import { PeriodIesModal } from "../components/PeriodIesModal";
import { PeriodTable } from "../components/PeriodTable";
import { ReopenPeriodModal } from "../components/ReopenPeriodModal";
import { periodService } from "../services/periodService";
import type { AcademicPeriod, PeriodStatus } from "../types/period.types";

export function PeriodsPage() {
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [busyPeriodId, setBusyPeriodId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PeriodStatus | "">("");

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<AcademicPeriod | null>(
    null,
  );
  const [periodToExtend, setPeriodToExtend] = useState<AcademicPeriod | null>(
    null,
  );
  const [isExtendModalOpen, setIsExtendModalOpen] = useState(false);
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);
  const [periodToReopen, setPeriodToReopen] = useState<AcademicPeriod | null>(
    null,
  );
  const [isIesModalOpen, setIsIesModalOpen] = useState(false);
  const [periodForIes, setPeriodForIes] = useState<AcademicPeriod | null>(
    null,
  );

  const fetchPeriods = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await periodService.getAll({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setPeriods(data);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudieron cargar los periodos académicos.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchPeriods();
  }, [fetchPeriods]);

  const handleOpenCreate = () => {
    setFeedbackMessage(null);
    setSelectedPeriod(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (period: AcademicPeriod) => {
    setFeedbackMessage(null);
    setSelectedPeriod(period);
    setIsFormModalOpen(true);
  };

  const handleOpenPeriod = async (period: AcademicPeriod) => {
    setBusyPeriodId(period.id);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      await periodService.open(period.id);
      setFeedbackMessage(`Periodo ${period.code} abierto correctamente.`);
      await fetchPeriods();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo abrir el periodo.",
      );
    } finally {
      setBusyPeriodId(null);
    }
  };

  const handleClosePeriod = async (period: AcademicPeriod) => {
    setBusyPeriodId(period.id);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      await periodService.close(period.id);
      setFeedbackMessage(`Periodo ${period.code} cerrado correctamente.`);
      await fetchPeriods();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo cerrar el periodo.",
      );
    } finally {
      setBusyPeriodId(null);
    }
  };

  return (
    <section className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1>Periodos académicos</h1>
          <p className="mt-1 text-sm text-muted">
            Administra los periodos, ventanas de cargue, autorreportes y
            ampliaciones de plazo por IES.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-opacity hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Nuevo periodo
        </button>
      </header>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar por código"
            placeholder="Buscar por código (ej. 2027-01)..."
            className="w-full rounded-control border border-muted bg-canvas py-2 pr-3.5 pl-10 text-sm text-ink placeholder:text-muted focus:border-secondary"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as PeriodStatus | "")
          }
          aria-label="Filtrar por estado"
          className="rounded-control border border-muted bg-canvas px-3.5 py-2 text-sm text-ink focus:border-secondary sm:w-48"
        >
          <option value="">Todos los estados</option>
          <option value="SCHEDULED">Programado</option>
          <option value="OPEN">Abierto</option>
          <option value="CLOSED">Cerrado</option>
        </select>
      </div>

      {feedbackMessage && (
        <div role="status" className="rounded-control border border-secondary/30 bg-secondary-soft px-4 py-3 text-sm text-ink">
          {feedbackMessage}
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-ink">
          {errorMessage}
        </div>
      )}

      <PeriodTable
        periods={periods}
        isLoading={isLoading}
        busyPeriodId={busyPeriodId}
        onEdit={handleOpenEdit}
        onOpenPeriod={handleOpenPeriod}
        onClosePeriod={handleClosePeriod}
        onExtendDeadline={(period) => {
          setFeedbackMessage(null);
          setPeriodToExtend(period);
          setIsExtendModalOpen(true);
        }}
        onReopenPeriod={(period) => {
          setFeedbackMessage(null);
          setPeriodToReopen(period);
          setIsReopenModalOpen(true);
        }}
        onManageIes={(period) => {
          setFeedbackMessage(null);
          setPeriodForIes(period);
          setIsIesModalOpen(true);
        }}
      />

      <PeriodFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSuccess={() => {
          setFeedbackMessage(
            selectedPeriod
              ? "Periodo actualizado correctamente."
              : "Periodo creado correctamente.",
          );
          fetchPeriods();
        }}
        period={selectedPeriod}
      />

      <ExtendDeadlineModal
        isOpen={isExtendModalOpen}
        onClose={() => setIsExtendModalOpen(false)}
        onSuccess={() => {
          setFeedbackMessage(
            "Plazo ampliado correctamente para la institución seleccionada.",
          );
          fetchPeriods();
        }}
        period={periodToExtend}
      />

      <ReopenPeriodModal
        isOpen={isReopenModalOpen}
        onClose={() => setIsReopenModalOpen(false)}
        onSuccess={() => {
          setFeedbackMessage("Periodo reabierto correctamente.");
          fetchPeriods();
        }}
        period={periodToReopen}
      />

      <PeriodIesModal
        isOpen={isIesModalOpen}
        onClose={() => setIsIesModalOpen(false)}
        onChanged={fetchPeriods}
        period={periodForIes}
      />
    </section>
  );
}
