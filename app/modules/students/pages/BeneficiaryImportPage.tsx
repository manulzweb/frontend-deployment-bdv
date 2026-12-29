import { useRef, useState, type DragEvent } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Download, FileSpreadsheet, RefreshCw, TriangleAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { sanitizeApiMessage } from "~/shared/api/httpClient";
import { notifyDataChanged } from "~/shell/data";
import { useUsuario } from "~/features/auth/session";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button, EmptyState, ErrorState, PageHeader, Stepper, Surface } from "~/shared/ui/primitives";
import { duration, easeOut } from "~/shared/motion";
import { useIsDesktop } from "../hooks/useMediaQuery";
import {
  beneficiaryService,
  type ImportRejectedRow,
  type ImportRejectionReason,
  type ImportReport,
  type ImportValidation,
} from "../services/beneficiaryService";
import { importFieldLabel } from "../constants/importTemplate";
import { institutionService } from "~/modules/institutions/services/institutionService";
import { prepareWorkbook } from "../utils/importWorkbook";
import { errorText } from "../utils/errors";
import { formatNumber, plural } from "../utils/format";

/** Limits of `POST /beneficiaries/import` (HU-06): `.xlsx`, at most 2 MiB. */
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const STEPS = ["Archivo", "Validación", "Importación"] as const;

const REASON_LABELS: Record<ImportRejectionReason, string> = {
  INVALID_ROW: "Datos incompletos o con formato inválido",
  DUPLICATE_IN_FILE: "Documento repetido en el archivo",
  ALREADY_REGISTERED: "Documento ya registrado",
  EMAIL_IN_USE: "Correo ya en uso",
  NOT_FOUND: "Institución o programa no encontrado",
};

export function describeImportError(reason: ImportRejectionReason | undefined, field: string | null, message: string) {
  if (field === "iesId") return "Revisa que el NIT esté escrito como texto y corresponda a una IES disponible.";
  if (reason === "NOT_FOUND" && field === "iesTaxId") return "No hay una IES disponible con ese NIT.";
  if (/document number is already registered/i.test(message)) return "Este número de documento ya está registrado.";
  if (/email is already registered|email.*in use/i.test(message)) return "Este correo electrónico ya está registrado.";
  if (/email is repeated/i.test(message)) return "Este correo electrónico está repetido en el archivo.";
  if (/program.*(?:not found|does not exist)/i.test(message)) return "El programa no pertenece a la institución indicada o no está disponible.";
  return sanitizeApiMessage(message) || "Revisa los datos de esta fila.";
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB` : `${(bytes / 1024 / 1024).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;
}

/** Client check before any request: extension, size and an actual file. */
function fileProblem(file: File): string | null {
  if (!/\.xlsx$/i.test(file.name)) return "El archivo debe ser un libro de Excel .xlsx. Descarga la plantilla si no la tienes.";
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > MAX_FILE_BYTES) return `El archivo pesa ${formatSize(file.size)}; el máximo es 2 MB.`;
  return null;
}

type Phase =
  | { step: "select" }
  | { step: "validating"; file: File }
  | { step: "review"; file: File; validation: ImportValidation }
  | { step: "done"; file: File; report: ImportReport };

export function BeneficiaryImportPage() {
  const usuario = useUsuario();
  const canManage = usuario?.permisos.includes("estudiantes:gestionar") ?? false;
  const picker = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ step: "select" });
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const validatingRef = useRef(0);

  async function selectFile(file: File | undefined) {
    if (!file || phase.step === "validating") return;
    const problem = fileProblem(file);
    if (problem) { setError(problem); return; }
    setError("");
    const run = ++validatingRef.current;
    setPhase({ step: "validating", file });
    try {
      const prepared = await prepareWorkbook(file, () => institutionService.getAll());
      if (run !== validatingRef.current) return;
      const validation = await beneficiaryService.validateWorkbook(prepared);
      if (run === validatingRef.current) setPhase({ step: "review", file: prepared, validation });
    } catch (cause) {
      if (run !== validatingRef.current) return;
      setPhase({ step: "select" });
      setError(errorText(cause, "No se pudo validar el archivo."));
    }
  }

  async function runImport() {
    if (phase.step !== "review") return;
    const report = await beneficiaryService.importWorkbook(phase.file);
    setPhase({ step: "done", file: phase.file, report });
    if (report.importedRows > 0) notifyDataChanged();
    const summary = plural(report.importedRows, "beneficiario importado", "beneficiarios importados");
    if (report.rejectedRows > 0) {
      toast.warning(summary, {
        description: plural(report.rejectedRows, "fila rechazada", "filas rechazadas"),
      });
    } else if (report.importedRows > 0) {
      toast.success(summary);
    }
  }

  const restart = () => { setError(""); setPhase({ step: "select" }); };
  const stepIndex = phase.step === "select" ? 0 : phase.step === "done" ? 2 : 1;

  if (!canManage) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Cargar Excel" />
        <Surface>
          <EmptyState title="No tienes permiso para importar beneficiarios"
            action={<Link to="/beneficiarios" className="btn btn-secondary">Ver beneficiarios</Link>} />
        </Surface>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={<Link to="/beneficiarios" className="inline-flex min-h-11 items-center hover:text-ink">Beneficiarios</Link>}
        title="Cargar Excel"
        subtitle="Primero validamos el archivo sin guardar nada; después confirmas la importación."
      />
      <div className="max-w-[880px]"><Stepper steps={STEPS} current={stepIndex} /></div>

      <input ref={picker} type="file" hidden
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void selectFile(file);
        }} />

      {error && <ErrorState message={error} />}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={phase.step} className="grid max-w-[880px] gap-5"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
          transition={{ duration: duration.medium, ease: easeOut }}>
          {phase.step === "select" && (
            <SelectStep dragging={dragging} setDragging={setDragging} onPick={() => picker.current?.click()} onDrop={selectFile} />
          )}

          {phase.step === "validating" && (
            <Surface className="flex items-center gap-4 p-5" role="status" aria-live="polite">
              <span aria-hidden className="size-6 shrink-0 animate-spin rounded-full border-[3px] border-primary-soft border-t-accent motion-reduce:animate-none" />
              <div className="min-w-0">
                <p className="truncate text-[16px] font-semibold text-ink">{phase.file.name}</p>
                <p className="text-[14px] text-muted">Validando en el servidor… Nada se guarda en este paso.</p>
              </div>
            </Surface>
          )}

          {phase.step === "review" && (
            <>
              <FileSummary file={phase.file} onReplace={() => picker.current?.click()} />
              <Counts items={[
                ["Filas revisadas", phase.validation.totalRows, "default"],
                ["Listas para importar", phase.validation.validRows, "accent"],
                ["Con errores", phase.validation.rejectedRows, phase.validation.rejectedRows ? "danger" : "default"],
              ]} />
              {phase.validation.rejectedRows > 0 && <RejectedRows rows={phase.validation.rejected} />}
              {phase.validation.validRows === 0 ? (
                <Surface className="p-5">
                  <p className="text-[16px] font-semibold text-ink">No hay filas para importar</p>
                  <p className="mt-1 text-[15px] text-muted">
                    {phase.validation.totalRows === 0 ? "La plantilla no tiene filas con datos." : "Corrige las filas con errores en Excel y reemplaza el archivo."}
                  </p>
                  <Button variant="secondary" className="mt-4" onClick={() => picker.current?.click()}>
                    <RefreshCw size={18} aria-hidden />Reemplazar archivo
                  </Button>
                </Surface>
              ) : (
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                  {phase.validation.rejectedRows > 0 && (
                    <p className="text-[14px] text-muted sm:mr-auto">Las filas con errores no se importarán; puedes corregirlas y cargarlas después.</p>
                  )}
                  <Button onClick={() => setConfirming(true)}>
                    <Upload size={18} aria-hidden />Importar {plural(phase.validation.validRows, "beneficiario")}
                  </Button>
                </div>
              )}
            </>
          )}

          {phase.step === "done" && (
            <>
              <Surface className="flex items-start gap-4 p-5" role="status">
                {phase.report.importedRows > 0
                  ? <CircleCheck size={28} aria-hidden className="shrink-0 text-secondary" />
                  : <TriangleAlert size={28} aria-hidden className="shrink-0 text-warning" />}
                <div className="min-w-0">
                  <p className="text-[18px] font-bold text-ink">
                    {phase.report.importedRows > 0 ? "Importación completada" : "No se importó ningún beneficiario"}
                  </p>
                  <p className="mt-1 text-[15px] text-muted">
                    {plural(phase.report.importedRows, "beneficiario registrado", "beneficiarios registrados")}
                    {phase.report.rejectedRows > 0 && ` · ${plural(phase.report.rejectedRows, "fila rechazada", "filas rechazadas")} durante la importación`}.
                  </p>
                </div>
              </Surface>
              {phase.report.rejectedRows > 0 && <RejectedRows rows={phase.report.rejected} />}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" className="w-full sm:w-auto" onClick={restart}><FileSpreadsheet size={18} aria-hidden />Cargar otro archivo</Button>
                <Link to="/beneficiarios" className="btn btn-primary w-full sm:w-auto">Ver beneficiarios</Link>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <ConfirmationDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Importar beneficiarios?"
        description={phase.step === "review"
          ? `Se registrarán ${plural(phase.validation.validRows, "beneficiario")} de «${phase.file.name}».${phase.validation.rejectedRows ? ` ${plural(phase.validation.rejectedRows, "fila", "filas")} con errores quedarán por fuera.` : ""} El servidor vuelve a validar cada fila.`
          : undefined}
        confirmLabel="Importar"
        onConfirm={runImport}
      />
    </div>
  );
}

function SelectStep({ dragging, setDragging, onPick, onDrop }: {
  dragging: boolean; setDragging: (value: boolean) => void; onPick: () => void; onDrop: (file: File | undefined) => void;
}) {
  const over = (event: DragEvent) => { event.preventDefault(); setDragging(true); };
  return (
    <>
      <Surface className="grid gap-3 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold text-ink">1. Descarga la plantilla</h2>
          <p className="mt-1 text-[15px] text-muted">
            Usa una fila por beneficiario, hasta un máximo de 1.000. Conserva los diez encabezados de la plantilla sin agregar, quitar ni repetir columnas.
          </p>
        </div>
        <a className="btn btn-secondary" href="/beneficiarios-plantilla.xlsx" download>
          <Download size={18} aria-hidden />Descargar plantilla
        </a>
        <p className="text-[13px] text-muted sm:col-span-2">Escribe el documento, el teléfono, el NIT de la IES y el ID del programa como texto para conservar los ceros iniciales. Usa el NIT de la institución (por ejemplo, 890102257-3) y el ID de un programa que le pertenezca.</p>
        {import.meta.env.DEV && (
          <a className="text-[14px] font-semibold text-secondary underline sm:col-span-2" href="/beneficiarios-prueba.xlsx" download>
            Descargar archivo de prueba (solo desarrollo)
          </a>
        )}
      </Surface>

      <div>
        <h2 className="mb-3 px-1 text-[17px] font-bold text-ink">2. Elige el archivo diligenciado</h2>
        <button type="button" onClick={onPick}
          onDragEnter={over} onDragOver={over} onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); onDrop(event.dataTransfer.files[0]); }}
          className={`grid min-h-52 w-full place-items-center gap-2 rounded-[22px] border-2 border-dashed p-6 text-center transition-colors ${
            dragging ? "border-accent bg-secondary-soft" : "border-line-strong bg-surface hover:bg-surface-2"}`}>
          <span className="grid justify-items-center gap-2">
            <Upload size={28} aria-hidden className="text-secondary" />
            <span className="text-[17px] font-semibold text-ink">Arrastra el archivo aquí o elígelo</span>
            <span className="text-[14px] text-muted">Libro de Excel .xlsx de hasta 2 MB</span>
          </span>
        </button>
      </div>
    </>
  );
}

function FileSummary({ file, onReplace }: { file: File; onReplace: () => void }) {
  return (
    <Surface className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <FileSpreadsheet size={24} aria-hidden className="shrink-0 text-secondary" />
      <div className="min-w-0 basis-[180px] flex-1">
        <p className="truncate text-[16px] font-semibold text-ink">{file.name}</p>
        <p className="text-[14px] text-muted">{formatSize(file.size)} · Validado, aún sin importar</p>
      </div>
      <Button variant="secondary" className="w-full sm:w-auto" onClick={onReplace}><RefreshCw size={18} aria-hidden />Reemplazar</Button>
    </Surface>
  );
}

function Counts({ items }: { items: Array<[string, number, "default" | "accent" | "danger"]> }) {
  return (
    <dl className="surface grid grid-cols-3 divide-x divide-line">
      {items.map(([label, value, tone]) => (
        <div key={label} className="flex min-w-0 flex-col justify-between px-3 py-4 sm:px-5">
          <dt className="text-[13px] font-semibold text-muted sm:text-[14px]">{label}</dt>
          <dd className={`tnum mt-1 text-[26px] leading-none font-bold sm:text-[30px] ${
            tone === "accent" ? "text-secondary" : tone === "danger" ? "text-danger" : "text-ink"}`}>{formatNumber(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Rejected rows with the Excel row number, the column and the reason. */
function RejectedRows({ rows }: { rows: ImportRejectedRow[] }) {
  const isDesktop = useIsDesktop();
  const sorted = [...rows].sort((a, b) => a.row - b.row);

  return (
    <section aria-labelledby="rejected-title" className="grid gap-3">
      <h2 id="rejected-title" className="px-1 text-[17px] font-bold text-ink">Filas con errores</h2>
      {isDesktop ? (
        <div className="surface overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line text-[13px] font-semibold text-muted">
                <th scope="col" className="w-24 px-5 py-3 lg:pl-8">Fila</th>
                <th scope="col" className="w-56 px-3 py-3">Columna</th>
                <th scope="col" className="px-5 py-3">Error</th>
              </tr>
            </thead>
            <tbody>
              {sorted.flatMap((row) => row.errors.map((issue, index) => (
                <tr key={`${row.row}-${index}`} className="border-b border-line last:border-b-0 align-top">
                  {index === 0 && (
                    <th scope="row" rowSpan={row.errors.length} className="tnum px-5 py-3 text-[15px] font-semibold text-ink lg:pl-8">{row.row}</th>
                  )}
                  <td className="px-3 py-3 text-[15px] text-ink">{importFieldLabel(issue.field)}</td>
                  <td className="px-5 py-3 text-[15px] text-ink">
                    {describeImportError(row.reason, issue.field, issue.message)}
                    {index === 0 && row.reason && <span className="mt-0.5 block text-[13px] text-muted">{REASON_LABELS[row.reason]}</span>}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="list-group">
          {sorted.map((row) => (
            <li key={row.row} className="px-4 py-3">
              <p className="text-[16px] font-semibold text-ink">
                Fila <span className="tnum">{row.row}</span>
                {row.reason && <span className="ml-2 text-[13px] font-normal text-muted">{REASON_LABELS[row.reason]}</span>}
              </p>
              <ul className="mt-1.5 grid gap-1.5">
                {row.errors.map((issue, index) => (
                  <li key={index} className="text-[15px] text-ink">
                    <span className="font-semibold">{importFieldLabel(issue.field)}:</span> {describeImportError(row.reason, issue.field, issue.message)}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
