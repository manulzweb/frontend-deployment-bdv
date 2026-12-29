import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemIcon, CommandList, CommandStatus,
} from "@ui-sdk/react/command";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { useAsyncOptions } from "@ui-sdk/react/async-options";
import {
  BookOpen, Building2, CalendarClock, FileSearch, FileSpreadsheet, GraduationCap, Monitor, Moon, Plus, Search, Sun, UserRound,
} from "lucide-react";
import { puedeEditarCatalogo, puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { httpClient } from "~/shared/api/httpClient";
import { loadInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { setAppearance, type Appearance } from "~/shared/theme/appearance";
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

const descriptions: Record<string, string> = {
  "/": "Consulta los indicadores y el seguimiento del programa.",
  "/estudiantes": "Busca estudiantes y consulta sus fichas académicas.",
  "/beneficiarios": "Consulta a los beneficiarios activos y su información.",
  "/mi-seguimiento": "Consulta tus notas y tu promoción.",
  "/plan-condonacion": "Consulta los planes de condonación y su estado.",
  "/instituciones": "Explora las instituciones y sus programas académicos.",
  "/modelos": "Consulta las plantillas, escalas y reglas de calificación.",
  "/periodos": "Consulta el calendario y los cierres de los periodos académicos.",
  "/configuracion": "Consulta los modelos de calificación y los ajustes disponibles.",
  "/usuarios": "Gestiona las cuentas, los roles y los permisos.",
  "/bitacora": "Consulta el historial de acciones del sistema.",
};

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogBackdrop className="palette-backdrop" />
    <DialogContent className="command-palette">
      <DialogTitle className="sr-only">Búsqueda global</DialogTitle>
      <PaletteContent onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>;
}

function PaletteContent({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const usuario = useUsuario();
  const iesId = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : undefined;
  const load = useCallback((query: string, options: { signal: AbortSignal }) =>
    usuario?.rol === "ESTUDIANTE" ? Promise.resolve([]) : searchRecords(query, options, iesId),
    [usuario, iesId]);
  const records = useAsyncOptions(load, { debounce: 300 });
  const pages = useMemo(() => visibleSections(usuario).flatMap((section) => section.items), [usuario]);
  const can = (permission: string) => !!usuario?.permisos.some((value) => value === permission);

  const actions = [
    can("estudiantes:gestionar") && { value: "action:new-beneficiary", label: "Registrar beneficiario", icon: Plus, to: "/beneficiarios?registrar=1", keywords: ["nuevo", "crear"] },
    can("estudiantes:gestionar") && { value: "action:import", label: "Cargar beneficiarios desde Excel", icon: FileSpreadsheet, to: "/beneficiarios/cargar-excel", keywords: ["importar", "plantilla"] },
    puedeEditarCatalogo(usuario) && { value: "action:new-model", label: "Crear modelo de calificación", icon: Plus, to: "/modelos?nuevo=1", keywords: ["nuevo", "plantilla"] },
    can("periodo:cierre:aprobar") && { value: "action:closures", label: "Revisar solicitudes de cierre", icon: CalendarClock, to: "/periodos?pendientes=1", keywords: ["aprobar", "rechazar"] },
    { value: "action:help", label: "Ayuda", icon: BookOpen, to: "/ayuda", keywords: ["soporte"] },
  ].filter((action) => !!action);

  const themes = [
    { value: "light", label: "Apariencia clara", icon: Sun },
    { value: "dark", label: "Apariencia oscura", icon: Moon },
    { value: "system", label: "Apariencia del sistema", icon: Monitor },
  ] satisfies { value: Appearance; label: string; icon: typeof Sun }[];
  const icons = { student: UserRound, ies: Building2, program: GraduationCap };
  const searching = Boolean(query.trim());
  const entries = [
    ...pages.filter(page => searching || !["/usuarios", "/bitacora"].includes(page.to)).map(page => ({
      ...page, value: "page:" + page.to, label: page.to === "/periodos" ? "Periodos" : page.label,
      detail: descriptions[page.to], group: "Ir a", run: () => navigate(page.to),
    })),
    ...(searching ? [
      ...records.items.filter(item => puedeNavegar(usuario, item.to.split("?")[0])).map(item => ({ ...item, icon: icons[item.kind], group: "Resultados", run: () => navigate(item.to) })),
      ...actions.map(action => ({ ...action, detail: action.label, group: "Acciones", run: () => navigate(action.to) })),
      ...themes.map(theme => ({ ...theme, keywords: ["tema"], detail: "Cambia la apariencia de la aplicación.", group: "Apariencia", run: () => setAppearance(theme.value) })),
    ] : []),
  ];
  const preview = entries.find(entry => entry.value === selected);

  return <>
    <Command defaultValue="page:/" onAction={setSelected} status={records.status}
      className="palette-command" onQueryChange={next => { setQuery(next); setSelected(""); records.setQuery(next); }}>
      <div className="palette-search">
        <Search size={21} aria-hidden />
        <CommandInput aria-label="Buscar estudiantes, IES, programas y módulos" placeholder="Buscar estudiantes, IES, programas..." />
        <button type="button" onClick={onClose} aria-label="Cerrar búsqueda"
          className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-[10px] text-muted transition-colors hover:bg-primary-soft hover:text-ink"><kbd>Esc</kbd></button>
      </div>
      <CommandStatus className="sr-only">{state => state.loading ? "Buscando…" : `${state.count} resultados`}</CommandStatus>
      <div className="palette-body">
        <div className="palette-results">
          <CommandEmpty className="p-3 text-sm text-muted">{state => state.loading ? "Buscando…" : "Sin resultados"}</CommandEmpty>
          <CommandList className="command-list">
            {Array.from(new Set(entries.map(entry => entry.group))).map(group =>
              <CommandGroup key={group}>
                <CommandGroupLabel className="command-label">{group}</CommandGroupLabel>
                {entries.filter(entry => entry.group === group).map(entry =>
                  <CommandItem key={entry.value} value={entry.value} label={entry.label} keywords={entry.keywords} className="command-item">
                    <CommandItemIcon><entry.icon size={19} aria-hidden /></CommandItemIcon>
                    <span>{entry.label}</span>
                  </CommandItem>
                )}
              </CommandGroup>
            )}
          </CommandList>
        </div>
        <aside className="palette-preview" aria-live="polite">
          {preview ? <div>
            <preview.icon size={36} aria-hidden />
            <h2>{preview.label}</h2>
            <p>{preview.detail}</p>
            <button type="button" className="btn btn-primary" onClick={() => { onClose(); preview.run(); }}>
              {preview.group === "Apariencia" ? "Aplicar" : "Ir"}
            </button>
          </div> : <div>
            <FileSearch size={66} strokeWidth={1.25} aria-hidden />
            <p>Selecciona un resultado<br />para ver sus detalles.</p>
          </div>}
        </aside>
      </div>
    </Command>
    <footer className="palette-footer">
      <span><kbd>↑ ↓</kbd> moverse</span><span><kbd>Enter</kbd> consultar</span>
      <span><kbd>Ctrl K</kbd> / <kbd>⌘ K</kbd></span>
    </footer>
  </>;
}
