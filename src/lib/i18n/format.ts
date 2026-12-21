/**
 * Small pieces of text that change with the language and that `Intl` does not write by itself. Dates, numbers, amounts and
 * percentages go through the formatters of next-intl (`useFormatter`) or `Intl`, never by hand.
 */

const KILOBYTE = 1024;
const MEGABYTE = KILOBYTE * KILOBYTE;
const GIGABYTE = KILOBYTE * MEGABYTE;

/** The size of a file as people read it: "1.2 MB" in English, "1,2 MB" in Spanish and Portuguese. */
export function formatBytes(bytes: number, locale: string): string {
  const [value, unit, digits] =
    bytes < KILOBYTE
      ? [bytes, "B", 0]
      : bytes < MEGABYTE
        ? [bytes / KILOBYTE, "KB", 0]
        : bytes < GIGABYTE
          ? [bytes / MEGABYTE, "MB", 1]
          : [bytes / GIGABYTE, "GB", 1];
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${unit}`;
}

/** Whole sentences as one text: Chinese and Japanese write no space after the full stop, the other languages do. */
export function joinSentences(sentences: readonly string[], locale: string): string {
  return sentences.join(/^(zh|ja)\b/.test(locale) ? "" : " ");
}
