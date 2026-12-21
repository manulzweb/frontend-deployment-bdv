/** Lowercase, without accents and with single spaces, so "  SofÍa " finds "Sofía". */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * True when every word of the query appears in the text, in any order and anywhere in it:
 * "sofia padilla" finds "Sofía Arrieta Padilla", "rrieta" too. An empty query matches all.
 */
export function matchesQuery(text: string, query: string): boolean {
  const haystack = normalize(text);
  return normalize(query).split(" ").filter(Boolean).every((word) => haystack.includes(word));
}

/** The period code of a year and a cut-off ("2026" and "2" → "2026-2"), as the periods are coded. */
export const periodCode = (year: string | number, cutoff: string | number) => `${year}-${cutoff}`;
