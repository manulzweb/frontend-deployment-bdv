import { useState, type ReactNode } from "react";
import { ChevronRight, History } from "lucide-react";
import { plural } from "~/modules/students/utils/format";
import { EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import type { useHistory } from "../hooks/useHistory";

const PAGE_SIZE = 10;
export const filtersClassName = "grid gap-3 sm:grid-cols-2";
/** Frame of a chart. */
export const panelClassName = "min-w-0 rounded-xl border border-line bg-surface p-3.5";

/** Loading, error and empty states of the three histories, the charts and, folded, the record behind every point. */
export function HistoryView<T extends { id: string }>({ state: { items, loading, error, retry }, label, empty, chart, children }: {
  state: ReturnType<typeof useHistory<T>>;
  /** Accessible name of the detail list. */
  label: string;
  empty: { title: string; description: string };
  chart: (items: T[]) => ReactNode;
  children: (item: T) => ReactNode;
}) {
  if (error) return <ErrorState message={error} onRetry={retry} />;
  if (!items) return <div role="status" aria-label="Cargando historial"><Skeleton className="h-64 w-full" /></div>;
  if (items.length === 0) return <EmptyState icon={<History size={24} aria-hidden />} {...empty} />;
  return (
    <div aria-busy={loading} className={`grid min-w-0 grid-cols-1 gap-4 ${loading ? "opacity-60" : ""}`}>
      {chart(items)}
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-[8px] text-[14px] font-semibold text-secondary [&::-webkit-details-marker]:hidden">
          <ChevronRight size={16} aria-hidden className="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
          Ver detalle ({plural(items.length, "registro")})
        </summary>
        <DetailList items={items} label={label}>{children}</DetailList>
      </details>
    </div>
  );
}

function DetailList<T extends { id: string }>({ items, label, children }: { items: T[]; label: string; children: (item: T) => ReactNode }) {
  const [wanted, setPage] = useState(1);
  const totalPages = Math.ceil(items.length / PAGE_SIZE);
  // The filters may leave fewer pages than the one being read.
  const page = Math.min(wanted, totalPages);
  return (
    <div className="grid gap-3 pt-2">
      <ul aria-label={label} className="grid gap-2">
        {items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => (
          <li key={item.id} className="rounded-xl border border-line bg-surface p-3.5">{children(item)}</li>
        ))}
      </ul>
      {totalPages > 1 && (
        <nav aria-label="Paginación del historial" className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-muted">Página {page} de {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
            <button type="button" className="btn btn-secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Siguiente</button>
          </div>
        </nav>
      )}
    </div>
  );
}
