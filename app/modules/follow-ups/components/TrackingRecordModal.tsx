import { useRemembered } from "~/shared/useRemembered";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { Permiso } from "~/features/auth/schemas";
import { useUsuario } from "~/features/auth/session";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { getInitials } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Skeleton } from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { currentPeriod, loadPeriods, notifyDataChanged } from "~/shell/data";
import { TRACKING_STATUS_BADGES } from "../constants/tracking";
import { trackingRecordService, type TrackingRecord, type TrackingWarning } from "../services/trackingRecordService";
import { bogotaDay, formatGrade, modelTypeLabel, warningText } from "../utils/tracking";
import { hasCorrection, markCorrection } from "../utils/corrections";
import { ClosurePanel } from "./ClosurePanel";
import { CutoffsPanel } from "./CutoffsPanel";
import { FormMessage, WarningList, cardClassName, errorText } from "./fields";
import { PeriodDataPanel } from "./PeriodDataPanel";
import { WellbeingPanel } from "./WellbeingPanel";

type Tab = "academic" | "period" | "summary";

const TAB_LABELS: Record<Tab, string> = {
  academic: "Notas",
  period: "Datos del periodo",
  summary: "Resumen y cierre",
};

/** The record opens in two modals: the academic follow-up, or wellbeing and life project. */
export type TrackingSection = "academic" | "wellbeing";

const SECTION_TEXT: Record<TrackingSection, { title: string; description: string }> = {
  academic: { title: "Ficha de seguimiento", description: "Beca de tu Vida · Notas, datos del periodo y cierre" },
  wellbeing: { title: "Bienestar y proyecto de vida", description: "Beca de tu Vida · Indicadores de bienestar y proyecto de vida del periodo" },
};

interface TrackingRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  beneficiary: { id: string; fullName: string } | null;
  institutionName: string;
  programName?: string | null;
  /** Opens the record of this period and hides the period picker (from the records list). */
  periodId?: string;
  /** Called after any change, so the screen behind refreshes. */
  onChanged?: () => void;
  /** Which modal: the academic follow-up (default) or wellbeing and life project. */
  section?: TrackingSection;
}

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "missing" }
  | { status: "ready"; record: TrackingRecord };

/** F4 / F5 / F7: the tracking record of a student in a period. */
export function TrackingRecordModal({ isOpen, onClose, beneficiary, institutionName, programName, periodId: fixedPeriodId, onChanged, section = "academic" }: TrackingRecordModalProps) {
  const me = useUsuario();
  const has = (permiso: Permiso) => !!me?.permisos.includes(permiso);
  const canRecord = has("ficha:registrar");
  const canReview = has("ficha:revisar");
  const tabs: Tab[] = ["academic", "period", "summary"];

  const [periods, setPeriods] = useState<AcademicPeriod[] | null>(null);
  // By id: the screens behind pass a new object on every render.
  const beneficiaryId = beneficiary?.id;
  const [chosenPeriodId, setPeriodId] = useRemembered(`tracking:${beneficiaryId ?? ""}/period`, "");
  const [defaultPeriodId, setDefaultPeriodId] = useState("");
  const periodId = fixedPeriodId ?? (chosenPeriodId || defaultPeriodId);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useRemembered<Tab>(`tracking:${beneficiaryId ?? ""}/tab`, "academic");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [opening, setOpening] = useState(false);
  // The fixed footer of the modal, always visible: the panel of the open tab puts its actions there.
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);
  const [unsaved, setUnsaved] = useState<Record<string, boolean>>({});
  const reportUnsaved = useCallback((key: string, value: boolean) => {
    setUnsaved((current) => (Boolean(current[key]) === value ? current : { ...current, [key]: value }));
  }, []);
  const [corrected, setCorrected] = useState(false);
  const once = useSingleSubmission();

  useEffect(() => {
    if (!isOpen) return;
    setWarnings([]);
    setLoad({ status: "loading" });
    let active = true;
    loadPeriods().then(
      (loaded) => {
        if (!active) return;
        setPeriods(loaded);
        setDefaultPeriodId(currentPeriod(loaded)?.id ?? "");
      },
      (error: unknown) => { if (active) setLoad({ status: "error", message: errorText(error, "No se pudieron cargar los periodos.") }); },
    );
    return () => { active = false; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !beneficiaryId || !periodId) return;
    const controller = new AbortController();
    setLoad({ status: "loading" });
    trackingRecordService.findForBeneficiary(beneficiaryId, periodId, controller.signal).then(
      (record) => {
        if (controller.signal.aborted) return;
        setCorrected(record !== null && hasCorrection(record.id));
        setLoad(record ? { status: "ready", record } : { status: "missing" });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ status: "error", message: errorText(error, "No se pudo cargar la ficha de seguimiento.") });
      },
    );
    return () => controller.abort();
  }, [isOpen, beneficiaryId, periodId, revision]);

  const period = periods?.find((item) => item.id === periodId);
  const record = load.status === "ready" ? load.record : null;

  const replace = (next: TrackingRecord, found: TrackingWarning[] = []) => {
    setLoad({ status: "ready", record: next });
    setWarnings(found.map((warning) => warningText(warning, next.gradingModel.decimals)));
    notifyDataChanged();
    onChanged?.();
  };

  const saved = (next: TrackingRecord, found: TrackingWarning[]) => {
    if (next.status === "CORRECTION_PENDING") {
      markCorrection(next.id, true);
      setCorrected(true);
    }
    replace(next, found);
  };
  const statusChanged = (next: TrackingRecord) => {
    markCorrection(next.id, false);
    setCorrected(false);
    replace(next);
  };

  const openRecord = () => once(async () => {
    if (!beneficiary || !periodId) return;
    setOpening(true);
    try {
      replace(await trackingRecordService.open(beneficiary.id, periodId));
      toast.success("Ficha abierta.");
    } catch (error) {
      toast.error(errorText(error, "No se pudo abrir la ficha."));
    } finally {
      setOpening(false);
    }
  });

  const bounds = period ? { start: bogotaDay(period.startDate), end: bogotaDay(period.endDate) } : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={SECTION_TEXT[section].title}
      description={SECTION_TEXT[section].description}
      size="5xl"
      fixedHeader
      fixedHeight
      bodyClassName="flex min-h-0 flex-1 flex-col bg-surface sm:rounded-b-panel"
      footer={section === "academic" && load.status === "ready"
        ? <div ref={setActionsSlot} className="modal-footer-slot w-full" />
        : undefined}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
        {beneficiary && (
          <section className={`${cardClassName} flex flex-wrap items-center justify-between gap-4`} aria-label="Estudiante y periodo">
            <div className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="grid size-9 flex-none place-items-center rounded-full bg-primary-soft text-xs font-bold text-ink">
                {getInitials(beneficiary.fullName)}
              </span>
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-ink">{beneficiary.fullName}</p>
                <p className="truncate text-xs text-muted">{[institutionName, programName].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-5">
              {record && (
                <>
                  <Fact label="Semestre" value={`${record.semester}.º`} />
                  <Fact label="Modelo" value={`${modelTypeLabel(record.gradingModel)} · v${record.gradingModel.version}`} />
                  <Fact label="Escala" value={`${formatGrade(record.gradingModel.scaleMin, record.gradingModel.decimals)} – ${formatGrade(record.gradingModel.scaleMax, record.gradingModel.decimals)}`} />
                  <div>
                    <p className="text-xs text-muted">Estado</p>
                    <StatusBadge status={record.status} options={TRACKING_STATUS_BADGES} />
                  </div>
                </>
              )}
              {fixedPeriodId ? (
                <Fact label="Periodo" value={period?.code ?? "…"} />
              ) : (
                <div className="w-[140px]">
                  <label htmlFor="tracking-period" className="mb-1 block text-xs text-muted">Periodo</label>
                  <select id="tracking-period" className="input" value={periodId} disabled={!periods}
                    onChange={(event) => { setPeriodId(event.target.value); setTab("academic"); setWarnings([]); }}>
                    {!periods && <option value="">Cargando…</option>}
                    {periods?.length === 0 && <option value="">Sin periodos</option>}
                    {periods?.map((item) => <option key={item.id} value={item.id}>{item.code}</option>)}
                  </select>
                </div>
              )}
            </div>
          </section>
        )}

        {load.status === "loading" || !beneficiary ? (
          <div role="status" aria-label="Cargando ficha" className="grid gap-3">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : load.status === "error" ? (
          <div className="grid gap-2">
            <FormMessage error={load.message} />
            <button type="button" className="btn btn-secondary w-fit" onClick={() => setRevision((value) => value + 1)}>Reintentar</button>
          </div>
        ) : load.status === "missing" ? (
          <section className={`${cardClassName} grid gap-3`}>
            <p className="text-[15px] font-semibold text-ink">Este estudiante aún no tiene ficha en el periodo {period?.code ?? ""}.</p>
            {canRecord && period?.status === "OPEN" ? (
              <>
                <p className="text-[13px] text-muted">Al abrirla hereda el modelo de calificación vigente de su programa o institución.</p>
                <button type="button" className="btn btn-primary w-fit" disabled={opening} onClick={() => void openRecord()}>
                  {opening ? "Abriendo…" : "Abrir ficha"}
                </button>
              </>
            ) : (
              <p className="text-[13px] text-muted">
                {canRecord ? "Solo se abren fichas en un periodo abierto." : "La abre el operador de la institución cuando registra las notas."}
              </p>
            )}
          </section>
        ) : section === "wellbeing" ? (
          <WellbeingPanel
            record={load.record}
            canRecord={has("bienestar:registrar")}
            canConfigure={has("ies:configurar")}
            canViewEvidence={has("evidencia:cargar") || has("plan:aprobar")}
            canUploadEvidence={has("evidencia:cargar")}
          />
        ) : (
          <>
            <div role="tablist" aria-label="Secciones de la ficha" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {tabs.map((item) => (
                <button
                  key={item}
                  id={`tracking-tab-${item}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === item}
                  aria-controls={`tracking-panel-${item}`}
                  onClick={() => { setTab(item); setWarnings([]); }}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-sm motion-safe:transition-colors ${tab === item ? "border-primary bg-primary font-bold text-on-primary" : "border-line bg-surface text-ink hover:bg-canvas"}`}
                >
                  {TAB_LABELS[item]}
                </button>
              ))}
            </div>
            <WarningList warnings={warnings} />
            {/* The three stay mounted, so switching tabs keeps what was typed and not saved yet. */}
            {tabs.map((item) => {
              const actions = { active: tab === item, actionsSlot };
              return (
                <div key={`${load.record.id}:${item}`} id={`tracking-panel-${item}`} role="tabpanel" aria-labelledby={`tracking-tab-${item}`} hidden={tab !== item}>
                  {item === "academic" && <CutoffsPanel {...actions} record={load.record} period={bounds} canRecord={canRecord} onRecord={saved} onUnsaved={reportUnsaved} />}
                  {item === "period" && <PeriodDataPanel {...actions} restricted={me?.rol === "SUPERVISOR"} record={load.record} canRecord={canRecord} onRecord={saved} onUnsaved={reportUnsaved} />}
                  {item === "summary" && <ClosurePanel {...actions} record={load.record} canRecord={canRecord} canReview={canReview} onRecord={statusChanged}
                    unsaved={Object.values(unsaved).some(Boolean)} corrected={corrected} />}
                </div>
              );
            })}
          </>
        )}
      </div>
    </Modal>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="text-[13px] text-ink">{value}</p>
    </div>
  );
}
