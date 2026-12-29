import { useEffect, useId, useMemo, useState } from "react";
import { History } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { CutoffHistoryModal } from "~/modules/follow-ups/components/CutoffHistoryModal";
import { errorText } from "~/modules/students/utils/errors";
import { ApiError } from "~/shared/api/httpClient";
import { ErrorState, Skeleton } from "~/shared/ui/primitives";
import { onDataChanged } from "~/shell/data";
import { academicResultsService, type AcademicResult } from "../services/academicResultsService";
import { AcademicResultCard } from "./AcademicResultCard";

const LOAD_ERROR = "No se pudieron cargar los resultados académicos.";

interface AcademicResultsSectionProps {
  beneficiaryId: string;
  titleClassName: string;
}

/** Academic results of a student, one period at a time, inside the student file. */
export function AcademicResultsSection({ beneficiaryId, titleClassName }: AcademicResultsSectionProps) {
  const permisos = useUsuario()?.permisos;
  // Same permissions the API asks for in GET /tracking-records.
  const canView = (["ficha:registrar", "ficha:revisar", "reportes:ver"] as const).some((permiso) => permisos?.includes(permiso));
  const [results, setResults] = useState<AcademicResult[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [historyCutoff, setHistoryCutoff] = useState<{ cutoffId: string; title: string } | null>(null);
  const headingId = useId();

  // Another screen may record a cutoff while the file is open: read the results again.
  useEffect(() => onDataChanged(() => setAttempt((value) => value + 1)), []);

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    setError("");
    academicResultsService.listByBeneficiary(beneficiaryId, controller.signal).then(
      (list) => { if (!controller.signal.aborted) setResults(list); },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        // The text of a server failure is technical and in English.
        const failed = cause instanceof ApiError && cause.status >= 500;
        setError(failed ? LOAD_ERROR : errorText(cause, LOAD_ERROR));
      },
    );
    return () => controller.abort();
  }, [beneficiaryId, attempt, canView]);

  const selected = results?.find((result) => result.id === selectedId) ?? results?.[0];
  const savedCutoffs = useMemo(() => {
    if (!selected) return [];
    const components = [...selected.components].sort((a, b) => a.position - b.position);
    const total = components.length;
    const byComponent = new Map(selected.cutoffGrades.map((cg) => [cg.componentId, cg]));
    return components.flatMap((component) => {
      const grade = byComponent.get(component.id);
      if (!grade?.id) return [];
      const title = total === 1 ? "Nota" : `Corte ${component.position}`;
      return [{ cutoffId: grade.id, title }];
    });
  }, [selected]);

  if (!canView) return null;

  return (
    <section aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className={titleClassName}>Resultados académicos</h3>
        {!error && results && results.length > 1 ? (
          <select
            aria-label="Periodo de los resultados"
            className="input w-auto"
            value={selected?.id}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {results.map((result) => <option key={result.id} value={result.id}>{result.periodCode}</option>)}
          </select>
        ) : (
          !error && selected && <span className="text-xs text-muted">Periodo {selected.periodCode}</span>
        )}
      </div>
      {error ? (
        <div className="mt-2"><ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} /></div>
      ) : !results ? (
        <div role="status" aria-label="Cargando resultados académicos" className="mt-2">
          <Skeleton className="h-28 w-full" />
        </div>
      ) : selected ? (
        <>
          <AcademicResultCard result={selected} />
          {savedCutoffs.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted">Historial de correcciones:</span>
              {savedCutoffs.map((item) => (
                <button
                  key={item.cutoffId}
                  type="button"
                  onClick={() => setHistoryCutoff(item)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink transition-colors hover:bg-surface-2"
                >
                  <History size={13} aria-hidden className="text-muted" />
                  {item.title}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="mt-2 rounded-[14px] border border-line bg-surface-2 p-3.5 text-sm text-muted">
          Este estudiante aún no tiene fichas de seguimiento con resultados.
        </p>
      )}
      {selected && historyCutoff && (
        <CutoffHistoryModal
          isOpen
          onClose={() => setHistoryCutoff(null)}
          recordId={selected.id}
          cutoffId={historyCutoff.cutoffId}
          title={`${historyCutoff.title} (${selected.periodCode})`}
        />
      )}
    </section>
  );
}
