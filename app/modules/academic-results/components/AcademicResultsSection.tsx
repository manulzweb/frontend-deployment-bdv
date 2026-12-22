import { useEffect, useId, useState } from "react";
import { useUsuario } from "~/features/auth/session";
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

  if (!canView) return null;
  const selected = results?.find((result) => result.id === selectedId) ?? results?.[0];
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
        <AcademicResultCard result={selected} />
      ) : (
        <p className="mt-2 rounded-[14px] border border-line bg-surface-2 p-3.5 text-sm text-muted">
          Este estudiante aún no tiene fichas de seguimiento con resultados.
        </p>
      )}
    </section>
  );
}
