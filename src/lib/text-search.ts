/**
 * Text search for short lists held in the browser (the company switcher, "My companies"): case and accents do not
 * count, so "agencia" finds "Agencia Nube" and "cafe" finds "Café Aroma". Lists that come from the backend are
 * searched by the backend (`q`), not here.
 */

/** The text without accents, in lowercase and trimmed. */
export function foldText(value: string): string {
  // The combining marks (U+0300 to U+036F) that NFD splits off the letters: the accents
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** True when `text` holds the query (an empty query holds everything). */
export function matchesText(text: string, query: string): boolean {
  const wanted = foldText(query);
  return wanted === "" || foldText(text).includes(wanted);
}

/** The items whose name holds the query, in the same order. */
export function filterByName<T extends { name: string }>(items: readonly T[], query: string): T[] {
  return items.filter((item) => matchesText(item.name, query));
}
