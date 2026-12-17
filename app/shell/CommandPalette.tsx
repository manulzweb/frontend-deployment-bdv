import { useCallback, useMemo } from "react";
import { useNavigate } from "react-router";
import {
  Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemIcon, CommandList, CommandStatus,
} from "@ui-sdk/react/command";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { useAsyncOptions } from "@ui-sdk/react/async-options";
import {
  BookOpen, Building2, CalendarClock, FileSpreadsheet, GraduationCap, Monitor, Moon, Plus, Search, Sun, UserRound,
} from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { httpClient } from "~/shared/api/httpClient";
import { loadInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { setAppearance } from "~/shared/theme/appearance";
import { visibleSections } from "./navigation";

interface Result { value: string; label: string; detail: string; to: string; kind: "student" | "ies" | "program"; keywords: string[] }

/** Students, IES and programs within the user's scope; the backend restricts each list. */
async function searchRecords(query: string, { signal }: { signal: AbortSignal }, iesId?: string): Promise<Result[]> {
  const term = query.trim();
  if (term.length < 2) return [];
  const params = new URLSearchParams({ search: term, page: "1", limit: "5" });
  if (iesId) params.set("iesId", iesId);
  type Page<T> = { data?: T[] };
  const [students, programs, institutions] = await Promise.all([
    httpClient.get<Page<{ id: string; fullName: string; documentNumber: string; status: string }>>(`/beneficiaries?${params}`, { signal }).catch(() => ({ data: [] })),
    httpClient.get<Page<{ id: string; iesId: string; name: string; ies?: { name: string } }>>(`/programs?${params}`, { signal }).catch(() => ({ data: [] })),
    loadInstitutions().catch(() => []),
  ]);
  const needle = term.toLocaleLowerCase("es");
  return [
    ...(students.data ?? []).map((student) => ({
      value: `student:${student.id}`, kind: "student" as const, label: student.fullName, detail: `Doc. ${student.documentNumber}`,
      to: `/${student.status === "ACTIVE" ? "beneficiarios" : "estudiantes"}?q=${encodeURIComponent(student.documentNumber)}&ver=${encodeURIComponent(student.id)}`,
      keywords: [student.documentNumber, term],
    })),
    ...institutions.filter((ies) => (!iesId || ies.id === iesId) && ies.name.toLocaleLowerCase("es").includes(needle)).slice(0, 5).map((ies) => ({
      value: `ies:${ies.id}`, kind: "ies" as const, label: ies.name, detail: "Institución", to: `/instituciones/${ies.id}/programas`, keywords: [term],
    })),
    ...(programs.data ?? []).map((program) => ({
      value: `program:${program.id}`, kind: "program" as const, label: program.name, detail: program.ies?.name ?? "Programa",
      to: `/instituciones/${program.iesId}/programas?search=${encodeURIComponent(program.name)}`, keywords: [term],
    })),
  ];
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const usuario = useUsuario();
  const iesId = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : undefined;
  const load = useCallback((query: string, options: { signal: AbortSignal }) => searchRecords(query, options, iesId), [iesId]);
  const records = useAsyncOptions(load, { debounce: 300 });
  const pages = useMemo(() => visibleSections(usuario).flatMap((section) => section.items), [usuario]);
  const can = (permission: string) => !!usuario?.permisos.some((value) => value === permission);

  const actions = [
    can("estudiantes:gestionar") && { value: "action:new-beneficiary", label: "Registrar beneficiario", icon: Plus, to: "/beneficiarios?registrar=1", keywords: ["nuevo", "crear"] },
    can("estudiantes:gestionar") && { value: "action:import", label: "Cargar beneficiarios desde Excel", icon: FileSpreadsheet, to: "/beneficiarios/cargar-excel", keywords: ["importar", "plantilla"] },
    can("modelo:configurar") && { value: "action:new-model", label: "Crear modelo de calificación", icon: Plus, to: "/modelos?nuevo=1", keywords: ["nuevo", "plantilla"] },
    can("periodo:cierre:aprobar") && { value: "action:closures", label: "Revisar solicitudes de cierre", icon: CalendarClock, to: "/periods?pendientes=1", keywords: ["aprobar", "rechazar"] },
    { value: "action:help", label: "Ayuda", icon: BookOpen, to: "/help", keywords: ["soporte"] },
  ].filter((action) => !!action);

  const run = (value: string) => {
    onOpenChange(false);
    if (value.startsWith("theme:")) { setAppearance(value.slice(6) as "light" | "dark" | "system"); return; }
    const target = pages.find((page) => `page:${page.to}` === value)?.to
      ?? actions.find((action) => action.value === value)?.to
      ?? records.items.find((item) => item.value === value)?.to;
    if (target) navigate(target);
  };

  const icons = { student: UserRound, ies: Building2, program: GraduationCap };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="modal-backdrop" />
      <DialogContent className="command-palette popover-surface">
        <DialogTitle className="sr-only">Buscar y navegar</DialogTitle>
        <Command onAction={run} onQueryChange={(query) => records.setQuery(query)} status={records.status}>
          <div className="flex items-center gap-3 border-b border-line px-4">
            <Search size={19} aria-hidden className="shrink-0 text-faint" />
            <CommandInput aria-label="Buscar páginas, acciones, estudiantes, instituciones o programas"
              placeholder="Buscar estudiantes, IES, programas o acciones…"
              className="h-14 w-full min-w-0 bg-transparent text-[17px] text-ink outline-none placeholder:text-faint" />
            <kbd className="hidden shrink-0 rounded-[7px] bg-primary-soft px-1.5 py-0.5 text-[12px] text-muted sm:block">Esc</kbd>
          </div>
          <CommandStatus className="sr-only">{(state) => (state.loading ? "Buscando…" : `${state.count} resultados`)}</CommandStatus>
          <CommandEmpty className="px-5 py-10 text-center text-[15px] text-muted">
            {(state) => (state.loading ? "Buscando…" : state.query.trim() ? `No hay resultados para “${state.query}”.` : null)}
          </CommandEmpty>
          <CommandList className="command-list">
            {records.items.length > 0 && (
              <CommandGroup>
                <CommandGroupLabel className="command-label">Resultados</CommandGroupLabel>
                {records.items.map((item) => {
                  const Icon = icons[item.kind];
                  return (
                    <CommandItem key={item.value} value={item.value} label={item.label} keywords={item.keywords} className="command-item">
                      <CommandItemIcon><Icon size={18} aria-hidden /></CommandItemIcon>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      <span className="shrink-0 text-[13px] text-faint">{item.detail}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            <CommandGroup>
              <CommandGroupLabel className="command-label">Ir a</CommandGroupLabel>
              {pages.map((page) => (
                <CommandItem key={page.to} value={`page:${page.to}`} label={page.label} keywords={page.keywords} className="command-item">
                  <CommandItemIcon><page.icon size={18} aria-hidden /></CommandItemIcon>
                  {page.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup>
              <CommandGroupLabel className="command-label">Acciones</CommandGroupLabel>
              {actions.map((action) => (
                <CommandItem key={action.value} value={action.value} label={action.label} keywords={action.keywords} className="command-item">
                  <CommandItemIcon><action.icon size={18} aria-hidden /></CommandItemIcon>
                  {action.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup>
              <CommandGroupLabel className="command-label">Apariencia</CommandGroupLabel>
              <CommandItem value="theme:light" label="Apariencia clara" keywords={["tema", "claro"]} className="command-item"><CommandItemIcon><Sun size={18} aria-hidden /></CommandItemIcon>Apariencia clara</CommandItem>
              <CommandItem value="theme:dark" label="Apariencia oscura" keywords={["tema", "oscuro", "noche"]} className="command-item"><CommandItemIcon><Moon size={18} aria-hidden /></CommandItemIcon>Apariencia oscura</CommandItem>
              <CommandItem value="theme:system" label="Usar apariencia del sistema" keywords={["tema", "automático"]} className="command-item"><CommandItemIcon><Monitor size={18} aria-hidden /></CommandItemIcon>Usar apariencia del sistema</CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
        <footer className="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-[12px] text-faint sm:flex">
          <span><kbd className="font-semibold">↑ ↓</kbd> moverse</span>
          <span><kbd className="font-semibold">Enter</kbd> abrir</span>
          <span className="ml-auto">Ctrl K / ⌘ K</span>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
