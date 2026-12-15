import type {
  ContactInfo,
  Institution,
  InstitutionFormValues,
  InstitutionPayload,
  InstitutionUpdatePayload,
} from "../types/institution.types";

/** One-line summary of the contact data, e.g. "Ana Ruiz · ana@ies.edu.co". */
export function formatContact(contact: ContactInfo | null | undefined): string {
  if (!contact) return "—";
  const parts = [contact.contactName, contact.email, contact.phone].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

export function toFormValues(institution: Institution | null): InstitutionFormValues {
  const contact = institution?.contactInfo ?? {};
  return {
    name: institution?.name ?? "",
    taxId: institution?.taxId ?? "",
    contactName: contact.contactName ?? "",
    email: contact.email ?? "",
    phone: contact.phone ?? "",
    address: contact.address ?? "",
    website: contact.website ?? "",
    reason: "",
    status: institution?.status ?? "DRAFT",
  };
}

/** Builds the backend body; empty contact fields are dropped, and no contact at all becomes null. */
export function toPayload(values: InstitutionFormValues): InstitutionPayload {
  const contactInfo: ContactInfo = {};
  const keys = ["contactName", "email", "phone", "address", "website"] as const;
  for (const key of keys) {
    const value = values[key].trim();
    if (value) contactInfo[key] = value;
  }
  return {
    name: values.name.trim(),
    taxId: values.taxId.trim(),
    contactInfo: Object.keys(contactInfo).length > 0 ? contactInfo : null,
  };
}

export function toUpdatePayload(
  values: InstitutionFormValues,
  includeStatus: boolean,
): InstitutionUpdatePayload {
  return {
    ...toPayload(values),
    ...(includeStatus ? { status: values.status } : {}),
    ...(includeStatus && values.reason.trim() ? { reason: values.reason.trim() } : {}),
  };
}
