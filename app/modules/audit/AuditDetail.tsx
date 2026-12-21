import { useEffect, useState, type ReactNode } from "react";
import { useUsuario } from "~/features/auth/session";
import { INSTITUTION_STATUS_BADGES } from "~/modules/institutions/constants/institutionStatus";
import { loadInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { PROGRAM_SCHEDULE_LABELS } from "~/modules/programs/constants/programs";
import { programService } from "~/modules/programs/services/programService";
import { STUDENT_STATUS_BADGES } from "~/modules/students/constants/status";
import { studentService } from "~/modules/students/services/studentService";
import { ROLE_LABELS, USER_STATUS_BADGES } from "~/modules/users/constants/userLabels";
import type { UserRole } from "~/modules/users/schemas/userSchemas";
import { userService } from "~/modules/users/services/userService";
import { Skeleton } from "~/shared/ui/primitives";
import { Modal } from "~/shared/components/Modal";
import { auditChanges } from "./auditChanges";
import { actionLabels, reasonLabel, type AuditEntry } from "./auditService";

type NameOfIes = (id?: string | null) => string;
type Row = [label: string, value: string];
/** `iesId` is resolved while rendering, because the names of the IES may still be loading. */
interface CardData { rows: Row[]; iesId?: string | null }
interface Author extends CardData { name: string }

const dateFormat = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota",
});
const roleLabel = (role: string) => ROLE_LABELS[role as UserRole] ?? role;

/** Current data of the affected entity; `null` when its type has none to show. */
async function loadEntity(entry: AuditEntry, signal: AbortSignal): Promise<CardData | null> {
  const entity = entry.entity.toLowerCase();
  const studentId = entry.studentId || (entity === "beneficiary" || entity === "student" ? entry.entityId : "");
  if (studentId) {
    const student = await studentService.getById(studentId, signal);
    const program = await programService.getById(student.programId).then(({ name }) => name, () => "Programa no disponible");
    return {
      rows: [
        ["Documento", student.documentNumber],
        ["Programa", program],
        ["Estado actual", STUDENT_STATUS_BADGES[student.status]?.label ?? "Sin información"],
      ],
    };
  }
  if (entity === "user") {
    const user = await userService.get(entry.entityId);
    return { rows: [["Correo", user.email], ["Rol", roleLabel(user.role)], ["Estado actual", USER_STATUS_BADGES[user.status].label]] };
  }
  if (entity === "ies") {
    const ies = (await loadInstitutions()).find(({ id }) => id === entry.entityId);
    if (!ies) return null;
    return {
      rows: [
        ["NIT", ies.taxId],
        ["Correo", ies.contactInfo?.email || "Sin correo"],
        ["Estado actual", INSTITUTION_STATUS_BADGES[ies.status]?.label ?? "Sin información"],
      ],
    };
  }
  if (entity === "program") {
    const program = await programService.getById(entry.entityId);
    return {
      rows: [
        ["Institución", program.ies.name],
        ["Jornada", PROGRAM_SCHEDULE_LABELS[program.schedule]],
        ["Estado actual", program.active ? "Activo" : "Inactivo"],
      ],
    };
  }
  return entry.iesId ? { rows: [], iesId: entry.iesId } : null;
}

async function loadAuthor(entry: AuditEntry): Promise<Author | null> {
  if (entry.userId === "system") return null;
  const user = await userService.get(entry.userId);
  // The role is the one the author had when they made the change.
  const rows: Row[] = [["Correo", user.email], ["Rol", roleLabel(entry.userRole)]];
  if (user.iesId) return { name: user.name, rows, iesId: user.iesId };
  const isSecretariat = user.role === "ADMIN" || user.role === "SUPERVISOR";
  return { name: user.name, rows: [...rows, ["Institución", isSecretariat ? "Secretaría de Educación" : "Sin institución"]] };
}

/** Data of the cards; each one is `undefined` while loading and `null` if there is nothing to show. */
function useDetailData(entry: AuditEntry) {
  const [entity, setEntity] = useState<CardData | null>();
  const [author, setAuthor] = useState<Author | null>();
  useEffect(() => {
    const controller = new AbortController();
    const settle = <T,>(request: Promise<T | null>, set: (value: T | null) => void) => {
      void request.catch(() => null).then((value) => { if (!controller.signal.aborted) set(value); });
    };
    settle(loadEntity(entry, controller.signal), setEntity);
    settle(loadAuthor(entry), setAuthor);
    return () => controller.abort();
  }, [entry]);
  return { entity, author };
}

interface DetailProps { entry: AuditEntry; entityName: string; entityType: string; nameOf: NameOfIes }

export function AuditDetail({ entry, onClose, entityName, entityType, nameOf }: Omit<DetailProps, "entry"> & {
  entry: AuditEntry | null; onClose: () => void;
}) {
  return (
    // Like the plan form: the title stays on top, the reason and date at the bottom, and only the
    // content between them scrolls, so the scrollbar never reaches the rounded corners.
    <Modal isOpen={Boolean(entry)} onClose={onClose} size="3xl" fixedHeader bodyClassName="bg-surface"
      title="Detalle del registro" description={entry ? actionLabels[entry.action] : undefined}>
      {entry && <DetailBody key={entry.id} entry={entry} entityName={entityName} entityType={entityType} nameOf={nameOf} />}
    </Modal>
  );
}

function DetailBody({ entry, entityName, entityType, nameOf }: DetailProps) {
  const me = useUsuario();
  const { entity, author } = useDetailData(entry);
  const isSystem = entry.userId === "system";
  const unknownAuthor = author === undefined ? "Cargando…" : "Usuario no disponible";
  const authorName = isSystem ? "Sistema" : author?.name ?? (entry.userId === me?.id ? me.nombre : unknownAuthor);
  const changes = auditChanges(entry, nameOf);
  // Without any previous value (a creation, for example) the column would be empty.
  const hasBefore = changes.some(({ before }) => before !== null);
  const rowsOf = (card?: CardData | null): Row[] =>
    card ? [...card.rows, ...(card.iesId ? [["Institución", nameOf(card.iesId)] satisfies Row] : [])] : [];

  return (
    <>
    <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-6 pt-5 pb-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <PersonCard title="Entidad afectada" name={entityName} badge={entityType}
          highlighted={entityType === "Beneficiario"} rows={rowsOf(entity)} loading={entity === undefined} />
        <PersonCard title="Autor del cambio" name={authorName}
          badge={isSystem ? "Automático" : roleLabel(entry.userRole)} rows={rowsOf(author)} loading={author === undefined} />
      </div>

      <section className="grid gap-2.5">
        <h3 className="text-[16px] font-bold text-ink">Cambios realizados</h3>
        {changes.length > 0 ? (
          <>
            <div className="grid gap-2.5 sm:hidden">
              {changes.map(({ key, label, before, after }) => (
                <article key={key} className="grid gap-2 rounded-[16px] border border-line bg-surface-2 p-3.5 text-[14px]">
                  <p className="font-semibold text-ink wrap-anywhere">{label}</p>
                  {hasBefore && (
                    <div className="grid gap-0.5">
                      <span className={OVERLINE}>Antes</span>
                      <span className="whitespace-pre-wrap text-muted wrap-anywhere">{before ?? "Sin valor"}</span>
                    </div>
                  )}
                  <div className="grid gap-0.5">
                    <span className={OVERLINE}>Cambio realizado</span>
                    <span className="font-semibold whitespace-pre-wrap text-ink wrap-anywhere">{after ?? "Sin valor"}</span>
                  </div>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto rounded-[16px] border border-line sm:block">
              <table className="w-full min-w-[420px] table-fixed text-left text-[14px]">
                <thead className="bg-(--table-head) text-[13px] text-ink">
                  <tr>
                    <th scope="col" className={`${hasBefore ? "w-[30%]" : "w-[40%]"} px-4 py-3 font-semibold`}>Campo</th>
                    {hasBefore && <th scope="col" className="px-4 py-3 font-semibold">Antes</th>}
                    <th scope="col" className="px-4 py-3 font-semibold">Cambio realizado</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map(({ key, label, before, after }) => (
                    <tr key={key} className="border-t border-line align-top">
                      <th scope="row" className="px-4 py-3.5 font-semibold text-ink wrap-anywhere">{label}</th>
                      {hasBefore && <td className="px-4 py-3.5 whitespace-pre-wrap text-muted wrap-anywhere">{before ?? "Sin valor"}</td>}
                      <td className="px-4 py-3.5 font-semibold whitespace-pre-wrap text-ink wrap-anywhere">{after ?? "Sin valor"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : <p className="text-[14px] text-muted">Este registro no incluye cambios en los datos.</p>}
      </section>
    </div>

    <div className="shrink-0 border-t border-line px-6 pt-4 pb-[calc(16px+var(--safe-bottom))]">
      <dl className="grid rounded-[16px] border border-line bg-surface-2 sm:grid-cols-2">
        <Fact label="Motivo">{reasonLabel(entry.reason, "Sin motivo registrado")}</Fact>
        <Fact label="Fecha y hora" className={FACT_DIVIDER}>{dateFormat.format(new Date(entry.createdAt))}</Fact>
      </dl>
    </div>
    </>
  );
}

const OVERLINE = "text-[12px] font-bold tracking-[0.06em] text-muted uppercase";
const FACT_DIVIDER = "border-t border-line sm:border-t-0 sm:border-l";

function PersonCard({ title, name, badge, highlighted = false, rows, loading }: {
  title: string; name: string; badge: string; highlighted?: boolean; rows: Row[]; loading: boolean;
}) {
  return (
    <section aria-label={title} className="min-w-0 rounded-[18px] border border-line bg-surface-2 px-4 py-3">
      <p className={OVERLINE}>{title}</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 text-[16px] leading-tight font-bold text-ink wrap-anywhere">{name}</p>
        <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${highlighted ? "bg-secondary-soft text-secondary" : "bg-primary-soft text-ink"}`}>{badge}</span>
      </div>
      {loading ? (
        <div role="status" aria-label="Cargando datos" className="mt-2 grid gap-2">
          <Skeleton className="h-5" /><Skeleton className="h-5" /><Skeleton className="h-5" />
        </div>
      ) : rows.length > 0 && (
        <dl className="mt-1.5 text-[13px]">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 border-b border-line py-1 last:border-b-0 last:pb-0">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className={`text-right text-ink wrap-anywhere ${label === "Estado actual" ? "font-semibold" : ""}`}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function Fact({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 px-4 py-3 ${className}`}>
      <dt className={OVERLINE}>{label}</dt>
      <dd className="mt-0.5 text-[14px] text-ink wrap-anywhere">{children}</dd>
    </div>
  );
}
