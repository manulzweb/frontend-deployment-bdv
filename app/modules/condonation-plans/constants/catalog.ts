import type { CatalogItem } from "../services/planService";

/**
 * Spanish names for catalog items the backend stores in English (demo data). Only the label
 * changes: the plan still sends the item id the backend knows.
 */
const SPANISH_NAMES: Record<string, string> = {
  "community tutoring": "Tutoría comunitaria",
  "environmental volunteering": "Voluntariado ambiental",
  other: "Otra",
};

export function catalogLabel(item: CatalogItem): string {
  return SPANISH_NAMES[item.name.trim().toLowerCase()] ?? item.name;
}

/**
 * The catalog as the form lists it: Spanish names and one option per name, since "Other" and
 * "Otra" would both read "Otra". The backend order (by name, "Otra" last) is kept.
 */
export function catalogOptions(catalog: CatalogItem[]): { id: string; label: string }[] {
  const seen = new Set<string>();
  return catalog.flatMap((item) => {
    const label = catalogLabel(item);
    const key = label.toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ id: item.id, label }];
  });
}
