import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { EvidenceFileFormat, EvidenceStatus } from "../schemas/evidenceSchemas";

export const EVIDENCE_STATUS_BADGES: StatusBadgeMap<EvidenceStatus> = {
  PENDING: { label: "Pendiente de revisión", variant: "warning" },
  ACCEPTED: { label: "Aceptada", variant: "success" },
  REJECTED: { label: "Rechazada", variant: "danger" },
};

export const EVIDENCE_FORMAT_LABELS: Record<EvidenceFileFormat, string> = {
  PDF: "PDF",
  WORD: "Word",
  PNG: "PNG",
  JPG: "JPG",
};

export const EVIDENCE_DEFAULT_EXTENSION: Record<EvidenceFileFormat, string> = {
  PDF: "pdf",
  WORD: "docx",
  PNG: "png",
  JPG: "jpg",
};

const KNOWN_TYPES: Record<string, string> = {
  CONDONATION_PLAN: "Plan de condonación",
  LIFE_PROJECT: "Proyecto de vida",
  "Grade certificate": "Certificado de notas",
  "Activity evidence": "Soporte de actividad",
};

export function formatEvidenceType(raw: string): string {
  return KNOWN_TYPES[raw] ?? raw;
}

export function formatEvidenceSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;
}
