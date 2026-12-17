export const normalizeSearch = (value: string) => value.normalize('NFKC').toLowerCase().trim();

/** Prepare the query once per edit. Article text is normalized when the archive loads. */
export function archiveMatcher(query: string) {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return (searchable: string) => terms.every(term => searchable.includes(term));
}

export function matchesSearch(text: string, query: string): boolean {
  return archiveMatcher(query)(normalizeSearch(text));
}
