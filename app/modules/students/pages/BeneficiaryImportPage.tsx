import { sanitizeApiMessage } from "~/shared/api/httpClient";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { primaryButton, secondaryButton } from "../components/BeneficiaryForm";
import { beneficiaryService, type ImportValidation } from "../services/beneficiaryService";

const panel = "rounded-panel border border-line bg-surface p-6";
const maxFileSize = 2 * 1024 * 1024;
const fieldLabels: Record<string, string> = {
  fullName: "Nombre completo", documentNumber: "Número de documento", email: "Correo electrónico",
  phone: "Teléfono", originSchool: "Colegio de procedencia", iesId: "Institución (IES)",
  programId: "Programa académico", currentSemester: "Semestre", admissionDate: "Fecha de ingreso",
  cohortYear: "Convocatoria",
};

function describeError(message: string) {
  if (/document number is already registered/i.test(message)) return "Este número de documento ya está registrado.";
  if (/email is already registered/i.test(message)) return "Este correo electrónico ya está registrado.";
  if (/email is repeated/i.test(message)) return "Este correo electrónico está repetido en el archivo.";
  if (/program.*(?:not found|does not exist)/i.test(message)) return "El programa no pertenece a la institución indicada o no está disponible.";
  return sanitizeApiMessage(message) || "Revisa los datos de esta fila.";
}

export function BeneficiaryImportPage() {
  const navigate = useNavigate();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [validation, setValidation] = useState<ImportValidation>();
  const [pending, setPending] = useState<"validating" | "importing">();
  const [error, setError] = useState("");
  const [imported, setImported] = useState<number>();
  const [dragging, setDragging] = useState(false);

  async function selectFile(selected?: File) {
    if (!selected || pending) return;
    setValidation(undefined);
    setImported(undefined);
    setFile(selected);
    setError("");
    if (!/\.xlsx$/i.test(selected.name) || selected.size > maxFileSize || !selected.size) {
      setError("Selecciona un archivo .xlsx de hasta 2 MB con las filas que deseas importar.");
      return;
    }
    setPending("validating");
    try {
      setValidation(await beneficiaryService.validateWorkbook(selected));
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo validar el archivo.");
    } finally {
      setPending(undefined);
    }
  }

  async function confirm() {
    if (!file || !validation?.validRows || validation.rejectedRows || pending || imported !== undefined) return;
    setError("");
    setPending("importing");
    try {
      const result = await beneficiaryService.importWorkbook(file);
      if (result.rejectedRows === 0) {
        navigate("/beneficiarios", { replace: true, state: { importedRows: result.importedRows } });
        return;
      }
      setImported(result.importedRows);
      setValidation({ ...result, validRows: result.importedRows });
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo importar el archivo.");
    } finally {
      setPending(undefined);
    }
  }

  return (
    <section className="mx-auto max-w-[1180px] space-y-6 px-1 py-5 sm:px-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Carga masiva Excel</h1>
          <p className="mt-1 text-sm text-muted">Registra varios beneficiarios con una plantilla de Excel.</p>
        </div>
        {pending === "importing" ? <span className={secondaryButton}>Importando…</span> : <Link to="/beneficiarios" className={secondaryButton}>Volver al listado</Link>}
      </header>

      <input ref={picker} type="file" hidden accept=".xlsx" onChange={(event) => {
        const selected = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        void selectFile(selected);
      }} />

      {!file ? (
        <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
          <section className={panel}>
            <h2>Archivo de beneficiarios</h2>
            <p className="mt-2 text-sm text-muted">Adjunta la plantilla diligenciada para comprobar sus datos antes de importar.</p>
            <div className={"mt-4 grid min-h-48 place-content-center gap-2 rounded-control border border-dashed p-5 text-center " + (dragging ? "border-secondary bg-secondary-soft" : "border-line bg-canvas")}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void selectFile(event.dataTransfer.files[0]);
              }}>
              <span className="mx-auto rounded border border-line bg-surface px-3 py-1 text-xs text-muted">XLSX</span>
              <p className="text-sm font-semibold">Arrastra tu archivo aquí</p>
              <p className="text-xs text-muted">Formato admitido .xlsx</p>
              <button className={primaryButton} onClick={() => picker.current?.click()}>Seleccionar archivo</button>
            </div>
          </section>
          <aside className={panel}>
            <h2>Plantilla de Excel</h2>
            <p className="my-3 text-sm text-muted">Descarga la plantilla y completa una fila por beneficiario con sus datos personales y académicos.</p>
            <div className="space-y-3 border-t border-line pt-3 text-sm">
              <p className="font-semibold">Antes de subir el archivo</p>
              <ul className="list-disc space-y-1 pl-4 text-muted">
                <li>Conserva los encabezados de la plantilla.</li>
                <li>Usa una fila por persona y evita duplicados.</li>
                <li>Escribe el documento y el teléfono como texto.</li>
                <li>Verifica que cada programa corresponda a su IES.</li>
              </ul>
              <a className={secondaryButton + " inline-block"} href="/beneficiarios-plantilla.xlsx" download>Descargar plantilla</a>
              {import.meta.env.DEV && <a className="block text-sm font-semibold text-success-ink underline" href="/beneficiarios-prueba.xlsx" download>Descargar archivo de prueba</a>}
            </div>
          </aside>
        </div>
      ) : (
        <section className={panel + " flex flex-wrap items-center justify-between gap-4"}>
          <div className="min-w-0">
            <h2 className="break-all">{file.name}</h2>
            {validation && <p className="mt-1 text-sm text-muted">{validation.totalRows} filas revisadas · {validation.validRows} válidas · {validation.rejectedRows} con errores</p>}
            {pending === "validating" && <p role="status" className="mt-1 text-sm text-muted">Validando archivo…</p>}
          </div>
          <button className={secondaryButton} onClick={() => picker.current?.click()} disabled={Boolean(pending)}>Cambiar archivo</button>
        </section>
      )}

      {error && <p role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-danger-ink">{error}</p>}
      {validation && (
        <section className={panel + " space-y-4"}>
          <h2>Resultado de validación</h2>
          {validation.rejectedRows > 0 ? (
            <>
              <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-danger-ink">
                <p className="font-semibold">{imported === undefined ? "Corrige " + validation.rejectedRows + " filas para continuar" : imported + " registros importados · " + validation.rejectedRows + " rechazados"}</p>
                <p>{imported === undefined ? "Actualiza los datos en el archivo de Excel y vuelve a cargarlo." : "Para reintentar, sube únicamente las filas rechazadas después de corregirlas."}</p>
              </div>
              <div className="overflow-x-auto rounded-control border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-canvas text-muted"><tr><th scope="col" className="p-3">Fila</th><th scope="col" className="p-3">Campo</th><th scope="col" className="p-3">Error</th></tr></thead>
                  <tbody>{validation.rejected.flatMap((row) => row.errors.map((item, index) => (
                    <tr key={row.row + ":" + index} className="border-t border-line">
                      <td className="p-3">{row.row}</td><td className="p-3">{item.field ? fieldLabels[item.field] ?? item.field : "Registro"}</td>
                      <td className="p-3">{describeError(item.message)}</td>
                    </tr>
                  )))}</tbody>
                </table>
              </div>
              <div className="flex justify-end"><button className={primaryButton} onClick={() => picker.current?.click()}>Seleccionar archivo corregido</button></div>
            </>
          ) : validation.validRows > 0 ? (
            <>
              <div role="status" className="rounded-control border border-secondary/25 bg-secondary-soft px-4 py-3 text-sm text-ink">
                <p className="font-semibold text-success-ink">{validation.validRows} {validation.validRows === 1 ? "beneficiario listo" : "beneficiarios listos"} para importar</p>
                <p>Al confirmar, los registros se añadirán al listado de beneficiarios.</p>
              </div>
              <div className="flex justify-end">
                <button className={primaryButton} disabled={Boolean(pending)} onClick={() => void confirm()}>
                  {pending ? "Importando…" : "Importar " + validation.validRows + (validation.validRows === 1 ? " beneficiario" : " beneficiarios")}
                </button>
              </div>
            </>
          ) : <p role="status" className="text-sm text-muted">La plantilla no contiene filas para importar.</p>}
        </section>
      )}
    </section>
  );
}
