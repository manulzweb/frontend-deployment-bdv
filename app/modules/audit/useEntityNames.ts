import { useEffect, useMemo, useRef, useState } from "react";
import { gradingService } from "~/modules/grading/services/gradingService";
import { periodService } from "~/modules/periods/services/periodService";
import { studentTypeLabel } from "~/modules/students/constants/status";
import { studentService } from "~/modules/students/services/studentService";
import { userService } from "~/modules/users/services/userService";
import { entityLabel, type AuditEntry } from "./auditService";

/** The API rate-limits bursts, so names are requested a few at a time. */
const BATCH_SIZE = 4;

type NameOfIes = (id?: string | null) => string;

export interface LoadedEntity {
  name: string;
  /** Type that depends on the current state of the entity (Beneficiario / Estudiante). */
  type?: string;
}
export type LoadedEntities = ReadonlyMap<string, LoadedEntity | null>;

/** A name that the audit entry only identifies by id, and how to show it. */
export interface NameLookup {
  key: string;
  load: (signal: AbortSignal) => Promise<LoadedEntity>;
  /** Text of the cell once the name is loaded; the name alone by default. */
  format?: (name: string) => string;
  /** Shown when the name cannot be loaded. */
  fallback: string;
}

function snapshotField(entry: AuditEntry, field: string): unknown {
  for (const value of [entry.newValue, entry.oldValue]) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const found = (value as Record<string, unknown>)[field];
      if (found !== undefined && found !== null) return found;
    }
  }
  return undefined;
}
const snapshotId = (entry: AuditEntry, field: string) => {
  const value = snapshotField(entry, field);
  return typeof value === "string" ? value : "";
};

function versionLookup(versionId: string): Pick<NameLookup, "key" | "load"> {
  return {
    key: `grading-version:${versionId}`,
    load: async (signal) => {
      const { model, version } = await gradingService.getVersion(versionId, signal);
      return { name: `${model.name} (versión ${version})` };
    },
  };
}

/** Records that belong to a student are named after them. */
const STUDENT_RECORDS: Record<string, string> = {
  tracking_records: "Seguimiento de",
  cutoff_grades: "Nota de",
  english_records: "Inglés de",
  self_reports: "Autorreporte de",
};

const isStudentEntity = (entry: AuditEntry) => ["beneficiary", "student"].includes(entry.entity.toLowerCase());

/** `null` when the entry names the entity itself and no request is needed. */
export function nameLookup(entry: AuditEntry, nameOf: NameOfIes): NameLookup | null {
  const entity = entry.entity.toLowerCase();
  const atIes = (text: string) => (entry.iesId ? `${text} · ${nameOf(entry.iesId)}` : text);

  if (entity === "user") {
    return {
      key: `user:${entry.entityId}`,
      load: async () => ({ name: (await userService.get(entry.entityId)).name.trim() }),
      fallback: "Usuario no disponible",
    };
  }
  const studentId = entry.studentId || (isStudentEntity(entry) ? entry.entityId : "");
  if (studentId) {
    const prefix = STUDENT_RECORDS[entity];
    return {
      key: `student:${studentId}`,
      load: async (signal) => {
        const { fullName, status } = await studentService.getById(studentId, signal);
        return { name: fullName.trim(), type: studentTypeLabel(status) };
      },
      format: prefix ? (name) => `${prefix} ${name}` : undefined,
      fallback: "Estudiante no disponible",
    };
  }
  if (entity === "grading_model_versions") {
    return { ...versionLookup(entry.entityId), fallback: "Versión no disponible" };
  }
  const versionId = snapshotId(entry, "versionId");
  if (entity === "ies_grading_models" && versionId) {
    return { ...versionLookup(versionId), format: atIes, fallback: atIes("Modelo no disponible") };
  }
  const periodId = snapshotId(entry, "periodId");
  if (entity === "period_ies_configs" && periodId) {
    return {
      key: `period:${periodId}`,
      load: async (signal) => ({ name: (await periodService.getById(periodId, signal)).code }),
      format: (code) => atIes(`Periodo ${code}`),
      fallback: atIes("Periodo no disponible"),
    };
  }
  return null;
}

/** Type of the entity. A student's depends on their current status; "Estudiante" if it cannot be loaded. */
export function entityType(entry: AuditEntry, loadedNames: LoadedEntities): string {
  if (!entry.entity) return "—";
  if (isStudentEntity(entry)) {
    const loaded = loadedNames.get(`student:${entry.studentId || entry.entityId}`);
    if (loaded === undefined) return "Cargando…";
    if (loaded?.type) return loaded.type;
  }
  return entityLabel(entry.entity);
}

/** Name of an entity that has none of its own, from what the entry records. */
export function describeUnnamed(entry: AuditEntry): string {
  const entity = entry.entity.toLowerCase();
  if (entity === "self_report_forms") {
    const version = snapshotField(entry, "version");
    return typeof version === "number" ? `Autorreporte (versión ${version})` : "Autorreporte";
  }
  if (entity === "self_reports" && entry.action === "REPORT_EXPORT") return "Reporte de autorreportes";
  return "Nombre no disponible";
}

/** Key of an author's name in the map `useAuthorNames` returns. */
export const authorKey = (userId: string) => `user:${userId}`;

/** Request of the name of the author of the entry; `null` for system entries and for the signed-in user. */
export function authorLookup(entry: AuditEntry, myId: string | undefined): NameLookup | null {
  const { userId } = entry;
  if (!userId || userId === "system" || userId === myId) return null;
  return {
    key: authorKey(userId),
    load: async () => ({ name: (await userService.get(userId)).name.trim() }),
    fallback: "—",
  };
}

/**
 * Names loaded by `lookups`, by key. Each one is requested once while the page is open. `null` means
 * the name could not be loaded; it is tried again when the lookups change.
 */
function useLookups(lookups: (NameLookup | null)[]): LoadedEntities {
  const [names, setNames] = useState<LoadedEntities>(new Map());
  const known = useRef(new Map<string, LoadedEntity | null>());

  useEffect(() => {
    const missing = new Map<string, NameLookup>();
    for (const lookup of lookups) {
      if (lookup && !known.current.get(lookup.key)) missing.set(lookup.key, lookup);
    }
    const pending = [...missing.values()];
    if (pending.length === 0) return;
    const controller = new AbortController();
    void (async () => {
      for (let i = 0; i < pending.length; i += BATCH_SIZE) {
        await Promise.all(pending.slice(i, i + BATCH_SIZE).map(async ({ key, load }) => {
          const loaded = await load(controller.signal).then((value) => (value.name ? value : null), () => null);
          if (!controller.signal.aborted) known.current.set(key, loaded);
        }));
        if (controller.signal.aborted) return;
        setNames(new Map(known.current));
      }
    })();
    return () => controller.abort();
  }, [lookups]);

  return names;
}

/** Names of the entities in `entries`, by lookup key. */
export function useEntityNames(entries: AuditEntry[] | undefined, nameOf: NameOfIes): LoadedEntities {
  const lookups = useMemo(() => (entries ?? []).map((entry) => nameLookup(entry, nameOf)), [entries, nameOf]);
  return useLookups(lookups);
}

/**
 * Names of the authors of `entries`, by `authorKey`. Only when `enabled` (the administrator):
 * the API sends just the author's id, and only the administrator may see every user.
 */
export function useAuthorNames(entries: AuditEntry[] | undefined, enabled: boolean, myId: string | undefined): LoadedEntities {
  const lookups = useMemo(
    () => (enabled ? (entries ?? []).map((entry) => authorLookup(entry, myId)) : []),
    [entries, enabled, myId],
  );
  return useLookups(lookups);
}
