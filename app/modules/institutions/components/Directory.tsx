import { useField } from "formik";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, EmptyState, ErrorState, SearchField, Skeleton } from "~/shared/ui/primitives";
import type { useDirectory } from "../hooks/useDirectory";

type Filters = ReturnType<typeof useDirectory>;

export function Directory({ filters, placeholder, children, controls, meta, error, retry, empty, filtered }: {
  filters: Filters; placeholder: string; children: ReactNode; controls: ReactNode;
  meta?: { total: number; totalPages: number; page: number; hasPrev: boolean; hasNext: boolean };
  error?: string; retry: () => void; empty: string; filtered: boolean;
}) {
  const { input, setInput, change, reset } = filters;
  return <div className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-center gap-2">
      <SearchField className="basis-60 grow [&>input]:pr-12 [&>button]:size-11" label={placeholder} placeholder={placeholder}
        value={input} onChange={setInput} maxLength={150} />
      {controls}
      {(filtered || input) && <Button variant="ghost" onClick={reset}>Limpiar filtros</Button>}
    </div>
    {error ? <ErrorState message={error} onRetry={retry} /> : !meta ? (
      <div role="status" aria-label="Cargando resultados" className="grid gap-2">
        <Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" />
      </div>
    ) : meta.page > Math.max(1, meta.totalPages) ? (
      <EmptyState title="Esta página ya no tiene resultados" action={<Button onClick={() => change("page", "")}>Volver al inicio</Button>} />
    ) : !meta.total ? (
      <EmptyState title={filtered ? "Sin coincidencias" : empty}
        description={filtered ? "Prueba con otro nombre o cambia los filtros." : undefined} />
    ) : <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted tnum">
        <span role="status">{meta.total.toLocaleString("es-CO")} {meta.total === 1 ? "resultado" : "resultados"}</span>
        {meta.totalPages > 1 && <nav aria-label="Páginas de resultados" className="flex items-center gap-2">
          <Button variant="secondary" aria-label="Página anterior" disabled={!meta.hasPrev} onClick={() => change("page", String(meta.page - 1))}><ChevronLeft size={18} /></Button>
          {meta.page} de {meta.totalPages}
          <Button variant="secondary" aria-label="Página siguiente" disabled={!meta.hasNext} onClick={() => change("page", String(meta.page + 1))}><ChevronRight size={18} /></Button>
        </nav>}
      </div>
      {children}
    </>}
  </div>;
}

export function FormField({ name, label, type = "text", children, required, className }: {
  name: string; label: string; type?: string; children?: ReactNode; required?: boolean; className?: string;
}) {
  const [field, meta] = useField<string>(name);
  const error = meta.touched && meta.error;
  const props = { ...field, required, className: "input", "aria-invalid": Boolean(error), "aria-describedby": error ? name + "-error" : undefined };
  return <label className={`grid min-w-0 content-start gap-1.5 ${className ?? ""}`}>
    <span className="field-label mb-0">{label}</span>
    {children ? <select {...props}>{children}</select> : <input {...props} type={type} />}
    {error && <span role="alert" className="field-error mt-0" id={name + "-error"}>{error}</span>}
  </label>;
}
