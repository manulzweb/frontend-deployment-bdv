import { useCallback, useEffect, useMemo, useState } from "react";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { StatsCards } from "../components/StatsCards";
import { StudentDetailDrawer } from "../components/StudentDetailDrawer";
import { StudentFilters } from "../components/StudentFilters";
import { FollowUpModal } from "~/modules/follow-ups/components/FollowUpModal";
import { StudentsTable } from "../components/StudentsTable";
import { EMPTY_STUDENT_FILTERS, STUDENTS_PAGE_SIZE } from "../constants/status";
import { studentService } from "../services/studentService";
import type { Pagination, Student, StudentFilterValues, StudentQuery } from "../types/student.types";

const SEARCH_DEBOUNCE_MS = 350;

interface StudentsPageProps {
  /** Ready for authentication: an operator only sees their IES (the backend enforces it). */
  userRole?: "ADMIN" | "OPERADOR_IES";
}

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/** Turns the form values into backend query params, dropping values the backend would reject. */
function toQuery(filters: StudentFilterValues, page: number): StudentQuery {
  const cohortYear = Number(filters.cohortYear);
  return {
    search: filters.search.trim() || undefined,
    iesId: filters.iesId || undefined,
    status: filters.status || undefined,
    cohortYear: Number.isInteger(cohortYear) && cohortYear >= 1900 && cohortYear <= 9999 ? cohortYear : undefined,
    page,
    limit: STUDENTS_PAGE_SIZE,
  };
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function StudentsPage({ userRole = "ADMIN" }: StudentsPageProps) {
  const isAdmin = userRole === "ADMIN";

  const [filters, setFilters] = useState<StudentFilterValues>(EMPTY_STUDENT_FILTERS);
  const [page, setPage] = useState(1);
  const debouncedFilters = useDebouncedValue(filters, SEARCH_DEBOUNCE_MS);

  const [students, setStudents] = useState<Student[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [counts, setCounts] = useState<{ total: number | null; active: number | null }>({ total: null, active: null });
  const { institutions, nameOf } = useInstitutions();
  const [revision, setRevision] = useState(0);
  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")), [institutions],
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [viewedStudent, setViewedStudent] = useState<Student | null>(null);
  // Bumped on every opening so the follow-up form starts empty on the first tab.
  const [followUpSession, setFollowUpSession] = useState(0);
  const [followUpStudent, setFollowUpStudent] = useState<Student | null>(null);
  const [isFollowUpOpen, setIsFollowUpOpen] = useState(false);

  // Headline counts: the totals of two one-row queries, so no student data is downloaded.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      studentService.getAll({ page: 1, limit: 1 }),
      studentService.getAll({ page: 1, limit: 1, status: "ACTIVE" }),
    ])
      .then(([all, active]) => {
        if (!cancelled) setCounts({ total: all.pagination.total, active: active.pagination.total });
      })
      .catch(() => {
        // The list request reports the error; the cards just stay at "—".
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    studentService
      .getAll(toQuery(debouncedFilters, page))
      .then((response) => {
        if (cancelled) return;
        setStudents(response.data);
        setPagination(response.pagination);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStudents([]);
        setPagination(null);
        setErrorMessage(errorText(error, "No se pudieron cargar los estudiantes."));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedFilters, page, revision]);


  const handleFiltersChange = useCallback((next: StudentFilterValues) => {
    setFilters(next);
    setPage(1);
  }, []);
  const clearFilters = useCallback(() => handleFiltersChange(EMPTY_STUDENT_FILTERS), [handleFiltersChange]);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const handleStudentUpdated = useCallback((updated: Student) => {
    setViewedStudent((current) => current?.id === updated.id ? updated : current);
    setRevision((value) => value + 1);
    setStudents((current) =>
      current.map((student) => (student.id === updated.id ? updated : student)),
    );
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 pt-2 pb-12">
      <div>
        <h1 className="mb-1.5 text-[30px] text-ink">Estudiantes</h1>
        <p className="text-[13px] text-muted">Directorio y seguimiento integral de beneficiarios.</p>
      </div>

      {errorMessage && (
        <p role="alert" className="rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-risk-high">
          {errorMessage}
        </p>
      )}

      <StatsCards total={counts.total} active={counts.active} />

      <StudentFilters
        filters={filters}
        institutions={sortedInstitutions}
        showInstitutionFilter={isAdmin}
        onChange={handleFiltersChange}
        onClear={clearFilters}
      />

      <StudentsTable
        students={students}
        pagination={pagination}
        isLoading={isLoading}
        nameOf={nameOf}
        onPageChange={setPage}
        onView={(student) => {
          setViewedStudent(student);
          setIsDrawerOpen(true);
        }}
        onNewFollowUp={(student) => {
          setFollowUpStudent(student);
          setFollowUpSession((value) => value + 1);
          setIsFollowUpOpen(true);
        }}
      />

      <FollowUpModal
        key={followUpSession}
        isOpen={isFollowUpOpen}
        onClose={() => setIsFollowUpOpen(false)}
        student={followUpStudent}
        institutionName={followUpStudent ? nameOf(followUpStudent.iesId) : ""}
      />

      <StudentDetailDrawer
        isOpen={isDrawerOpen}
        student={viewedStudent}
        institutionName={viewedStudent ? nameOf(viewedStudent.iesId) : undefined}
        onClose={closeDrawer}
        onUpdated={handleStudentUpdated}
      />
    </div>
  );
}
