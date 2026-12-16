import { useCallback, useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { Link, useLocation } from "react-router";
import { FollowUpModal } from "~/modules/follow-ups/components/FollowUpModal";
import { LastFollowUp, NewFollowUpButton } from "~/modules/follow-ups/components/LastFollowUp";
import { positiveNumericInputProps } from "~/shared/utils/numericInput";
import { BeneficiaryForm, primaryButton, secondaryButton } from "../components/BeneficiaryForm";
import { BeneficiaryDetailDrawer } from "../components/BeneficiaryDetailDrawer";
import type { Program } from "~/modules/programs/types/program.types";
import { beneficiaryService } from "../services/beneficiaryService";
import { studentService } from "../services/studentService";
import type { Student, StudentListResponse } from "../types/student.types";

const filterClass = "mt-1 h-11 w-full rounded-control border border-line bg-surface px-3 text-muted";
const columns = ["Beneficiario", "Documento", "Institución (IES)", "Programa académico", "Semestre", "Convocatoria", "Último seguimiento", "Acciones"];

export function BeneficiariesPage() {
  const { institutions, nameOf, error: institutionError } = useInstitutions();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [search, setSearch] = useState("");
  const [iesId, setIesId] = useState("");
  const [programId, setProgramId] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<StudentListResponse>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [modal, setModal] = useState<"new">();
  const importedRows = useLocation().state?.importedRows as number | undefined;
  // Bumped on every opening so the follow-up form starts empty on the first tab.
  const [followUpSession, setFollowUpSession] = useState(0);
  const [followUpStudent, setFollowUpStudent] = useState<Student | null>(null);
  const [isFollowUpOpen, setIsFollowUpOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [viewedStudent, setViewedStudent] = useState<Student | null>(null);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const handleStudentUpdated = useCallback((updated: Student) => {
    setViewedStudent((current) => current?.id === updated.id ? updated : current);
    setResult((current) => current && {
      ...current,
      data: current.data.map((student) => student.id === updated.id ? updated : student),
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    beneficiaryService.programs(controller.signal)
      .then((catalog) => {
        if (controller.signal.aborted) return;
        setPrograms(catalog);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setCatalogError(error.message);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setError("");
    setResult(undefined);
    const timer = setTimeout(() => {
      const cohortYear = Number(year);
      studentService.getAll({
        search: search.trim() || undefined,
        iesId: iesId || undefined,
        programId: programId || undefined,
        cohortYear: cohortYear >= 1900 && cohortYear <= 9999 ? cohortYear : undefined,
        page,
      }).then((response) => {
        if (!cancelled) setResult(response);
      }).catch((error: Error) => {
        if (!cancelled) setError(error.message);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, iesId, programId, year, page, revision]);

  const refresh = () => {
    setPage(1);
    setRevision((current) => current + 1);
  };

  return (
    <section className="w-full space-y-6 pt-2 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Beneficiarios</h1>
          <p className="mt-1 text-sm text-muted">Consulta y registra a los estudiantes vinculados al programa de becas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={secondaryButton} to="/beneficiarios/cargar-excel">Cargar Excel</Link>
          <button className={primaryButton} onClick={() => setModal("new")}>+ Nuevo beneficiario</button>
        </div>
      </header>
      <div className="grid gap-3 rounded-panel border border-line bg-surface p-4 text-[13px] sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_.8fr]">
        <label>Buscar beneficiario
          <div className="relative">
            <img src="/dashboard/search.svg" alt="" className="absolute left-3 top-4 size-4" />
            <input className={filterClass + " pl-10"} placeholder="Nombre o número de documento" maxLength={150} value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
        </label>
        <label>Institución (IES)
          <select className={filterClass} value={iesId} onChange={(event) => {
            setIesId(event.target.value); setProgramId(""); setPage(1);
          }}>
            <option value="">Todas las instituciones</option>
            {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
          </select>
        </label>
        <label>Programa académico
          <select className={filterClass} value={programId} onChange={(event) => { setProgramId(event.target.value); setPage(1); }}>
            <option value="">Todos los programas</option>
            {programs.filter((program) => !iesId || program.iesId === iesId).map((program) => (
              <option key={program.id} value={program.id}>{program.name}{!iesId && " · " + nameOf(program.iesId)}</option>
            ))}
          </select>
        </label>
        <label>Convocatoria
          <input className={filterClass} pattern="[0-9]{4}" maxLength={4}
            {...positiveNumericInputProps({ allowDecimal: false })}
            placeholder="Todos los años" value={year} onChange={(event) => {
              setYear(event.target.value.replace(/\D/g, "")); setPage(1);
            }} />
        </label>
      </div>
      {(catalogError || institutionError) && <p role="alert" className="text-danger-ink">No se pudo cargar el catálogo. {catalogError || institutionError}</p>}
      {(status || importedRows !== undefined) && (
        <p role="status" className="rounded-control border border-secondary/25 bg-secondary-soft px-4 py-3 text-sm font-semibold text-success-ink">
          {status || (importedRows === 1 ? "Se importó 1 beneficiario correctamente." : "Se importaron " + importedRows + " beneficiarios correctamente.")}
        </p>
      )}
      <section className="overflow-hidden rounded-panel border border-line bg-surface">
        <div className="px-5 py-4">
          <h2>Listado de beneficiarios</h2>
          {result && <p className="mt-1 text-sm text-muted">{result.pagination.total} beneficiarios registrados{importedRows ? " · " + importedRows + " incorporados en esta carga" : ""}</p>}
        </div>
        {error && <p role="alert" className="border-t border-line p-5 text-sm text-danger-ink">
          {error}
        </p>}
        {!result && !error && <p role="status" className="border-t border-line p-5 text-sm text-muted">Cargando beneficiarios…</p>}
        {result && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-[13px]">
              <thead className="bg-canvas text-muted">
                <tr>{columns.map((column) => <th key={column} scope="col" className="px-5 py-3 font-semibold">{column}</th>)}</tr>
              </thead>
              <tbody>
                {result.data.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <th scope="row" className="px-5 py-5 font-semibold">{row.fullName}</th>
                    <td className="px-5 py-5">{row.documentNumber}</td>
                    <td className="px-5 py-5">{nameOf(row.iesId)}</td>
                    <td className="px-5 py-5">{programs.find((program) => program.id === row.programId)?.name ?? "Programa no disponible"}</td>
                    <td className="px-5 py-5">{row.currentSemester}.º</td>
                    <td className="px-5 py-5">{row.cohortYear}</td>
                    <td className="px-5 py-5"><LastFollowUp value={row.lastFollowUpAt} /></td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Ver detalle de ${row.fullName}`}
                        onClick={() => {
                          setViewedStudent(row);
                          setIsDrawerOpen(true);
                        }}
                        className="grid size-8 place-items-center rounded-lg bg-secondary-soft text-secondary hover:opacity-80"
                      >
                        <Eye size={15} aria-hidden="true" />
                      </button>
                      <NewFollowUpButton
                        studentName={row.fullName}
                        onClick={() => {
                          setFollowUpStudent(row);
                          setFollowUpSession((value) => value + 1);
                          setIsFollowUpOpen(true);
                        }}
                      />
                      </div>
                    </td>
                  </tr>
                ))}
                {result.data.length === 0 && <tr><td colSpan={columns.length} className="p-5 text-center text-muted">No se encontraron beneficiarios.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {result && result.pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-3 border-t border-line p-4 text-sm">
            <button className={secondaryButton} disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
            <span>{page} de {result.pagination.totalPages}</span>
            <button className={secondaryButton} disabled={page >= result.pagination.totalPages} onClick={() => setPage(page + 1)}>Siguiente</button>
          </div>
        )}
      </section>
      {modal === "new" && <BeneficiaryForm institutions={institutions} programs={programs} onClose={() => setModal(undefined)} onSaved={() => {
        setModal(undefined);
        setStatus("Beneficiario registrado.");
        refresh();
      }} />}
      <BeneficiaryDetailDrawer
        isOpen={isDrawerOpen}
        student={viewedStudent}
        institutionName={viewedStudent ? nameOf(viewedStudent.iesId) : undefined}
        onClose={closeDrawer}
        onUpdated={handleStudentUpdated}
      />
      <FollowUpModal
        key={followUpSession}
        isOpen={isFollowUpOpen}
        onClose={() => setIsFollowUpOpen(false)}
        student={followUpStudent}
        institutionName={followUpStudent ? nameOf(followUpStudent.iesId) : ""}
      />
    </section>
  );
}
