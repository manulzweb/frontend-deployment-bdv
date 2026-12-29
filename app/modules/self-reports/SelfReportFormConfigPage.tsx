import { useEffect, useState } from "react";
import { ClipboardList, Eye, Plus } from "lucide-react";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { Pager } from "~/modules/periods/components/PeriodData";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  Surface,
} from "~/shared/ui/primitives";
import { PublishSelfReportFormModal } from "./components/PublishSelfReportFormModal";
import { SelfReportFormVersionModal } from "./components/SelfReportFormVersionModal";
import {
  selfReportFormService,
  type SelfReportFormSummary,
} from "./selfReportFormService";

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

const VERSION_BADGE: StatusBadgeMap<"ACTIVE" | "INACTIVE"> = {
  ACTIVE: { label: "Activa", variant: "success" },
  INACTIVE: { label: "Histórica", variant: "neutral" },
};

export function SelfReportFormConfigPage() {
  const usuario = useUsuario();
  const canConfigure =
    usuario?.rol === "ADMIN" && tienePermiso(usuario, "autorreporte:configurar");

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<SelfReportFormSummary[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);

  useEffect(() => {
    if (!canConfigure) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    selfReportFormService.listForms({ page, limit: 20 }, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setItems(result.data);
        setMeta(result.meta);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(cause, "No se pudieron consultar las versiones del formulario."));
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [canConfigure, page, attempt]);

  if (!canConfigure) {
    return (
      <div className="grid gap-5">
        <PageHeader title="Formulario de autorreporte" />
        <Surface className="p-6">
          <EmptyState
            title="Sin acceso a esta configuración"
            description="Solo el Administrador puede habilitar preguntas y publicar versiones del autorreporte."
          />
        </Surface>
      </div>
    );
  }

  const activeForm = items.find((item) => item.active) ?? null;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Configuración"
        title="Formulario de autorreporte"
        subtitle="Administra el banco de preguntas habilitado para los estudiantes. Cada cambio publica una nueva versión y conserva el historial."
        actions={
          <Button variant="primary" onClick={() => setPublishOpen(true)}>
            <Plus size={16} aria-hidden />
            Nueva versión
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : loading ? (
        <Surface className="grid gap-2 p-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-[14px]" />
          ))}
        </Surface>
      ) : items.length === 0 ? (
        <Surface className="p-6">
          <EmptyState
            icon={<ClipboardList size={22} aria-hidden />}
            title="No hay versiones publicadas"
            description="Publica la primera versión seleccionando las preguntas del banco."
            action={
              <Button variant="primary" onClick={() => setPublishOpen(true)}>
                <Plus size={16} aria-hidden />
                Publicar primera versión
              </Button>
            }
          />
        </Surface>
      ) : (
        <Surface className="overflow-hidden p-0">
          <ul className="list-group rounded-none shadow-none md:hidden">
            {items.map((item) => (
              <li key={item.id} className="list-row flex-col items-stretch gap-2.5 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-ink">Versión v{item.version}</p>
                    <p className="tnum text-xs text-muted">
                      {item.questionCount} preguntas · {formatDateTime(item.createdAt)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {item.scoringComplete ? "Puntaje completo" : "Puntaje incompleto"}
                    </p>
                  </div>
                  <StatusBadge
                    status={item.active ? "ACTIVE" : "INACTIVE"}
                    options={VERSION_BADGE}
                  />
                </div>
                <Button variant="secondary" className="w-full" onClick={() => setDetailId(item.id)}>
                  <Eye size={16} aria-hidden />
                  Ver detalle
                </Button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">Versiones del formulario de autorreporte</caption>
              <thead className="bg-surface-2 text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-3 font-semibold">Versión</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Preguntas</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Puntuación</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Publicación</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-2">
                    <th scope="row" className="tnum px-4 py-3 font-semibold text-ink">
                      v{item.version}
                    </th>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={item.active ? "ACTIVE" : "INACTIVE"}
                        options={VERSION_BADGE}
                      />
                    </td>
                    <td className="tnum px-4 py-3 text-ink">{item.questionCount}</td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {item.scoringComplete ? "Completa" : "Incompleta"}
                    </td>
                    <td className="tnum px-4 py-3 text-xs text-muted whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" onClick={() => setDetailId(item.id)}>
                        <Eye size={16} aria-hidden />
                        Ver detalle
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && <Pager meta={meta} onChange={setPage} />}
        </Surface>
      )}

      <SelfReportFormVersionModal formId={detailId} onClose={() => setDetailId(null)} />

      <PublishSelfReportFormModal
        isOpen={publishOpen}
        activeFormId={activeForm?.id ?? null}
        onClose={() => setPublishOpen(false)}
        onPublished={() => {
          setPublishOpen(false);
          if (page !== 1) setPage(1);
          else setAttempt((value) => value + 1);
        }}
      />
    </div>
  );
}
