import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ApiError } from "~/shared/api/httpClient";
import { BottomSheet } from "~/shared/ui/Sheet";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";

export function periodError(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 403: return "Tu cuenta no tiene permiso para esta acción.";
      case 404: return "El periodo o la institución ya no está disponible.";
      case 409: return "El estado o los datos cambiaron. Actualiza la vista y revisa los plazos y las solicitudes.";
      case 429: return "Hay muchas consultas. Espera un momento e intenta de nuevo.";
      case 422: return "El servidor rechazó los datos. Revisa el calendario y el motivo del cambio.";
      case 400: return "Revisa los datos, las fechas y los plazos antes de continuar.";
    }
  }
  return "No se pudo completar la operación. Verifica tu conexión e intenta de nuevo.";
}

export function PeriodData<T>({ load, children, dismiss }: {
  dismiss?: () => void;
  load: (signal: AbortSignal) => Promise<T>;
  children: (result: T, refresh: () => void) => ReactNode;
}) {
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion(v => v + 1);
  const [result, setResult] = useState<{ load: typeof load; version: number } &
    ({ data: T } | { error: string })>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    load(signal).then(
      data => { if (!signal.aborted) setResult({ load, version, data }); },
      error => { if (!signal.aborted) setResult({ load, version, error: periodError(error) }); },
    );
    return () => controller.abort();
  }, [load, version]);
  if (result && result.load === load && result.version === version && "data" in result) {
    return children(result.data, refresh);
  }
  const content = result && result.load === load && result.version === version && "error" in result
    ? <div className="p-4"><ErrorState message={result.error} onRetry={refresh} /></div>
    : <div role="status" className="grid gap-3 p-4"><span className="sr-only">Cargando…</span>
      <Skeleton className="h-6 w-1/3" /><Skeleton className="h-12" /><Skeleton className="h-12" />
    </div>;
  return dismiss ? <BottomSheet open title="Detalle del periodo" onOpenChange={open => { if (!open) dismiss(); }}>
    {content}
  </BottomSheet> : content;
}

export function Pager({ meta, onChange }: {
  meta: { page: number; totalPages: number; hasNext: boolean; hasPrev: boolean };
  onChange: (page: number) => void;
}) {
  if (!meta.hasPrev && !meta.hasNext) return null;
  return <div className="flex items-center justify-center gap-3 border-t border-line py-2">
    <Button variant="ghost" aria-label="Página anterior" disabled={!meta.hasPrev} onClick={() => onChange(meta.page - 1)}><ChevronLeft size={18} /></Button>
    <span className="tnum text-sm text-muted" aria-live="polite">{meta.page} de {Math.max(meta.page, meta.totalPages)}</span>
    <Button variant="ghost" aria-label="Página siguiente" disabled={!meta.hasNext} onClick={() => onChange(meta.page + 1)}><ChevronRight size={18} /></Button>
  </div>;
}
