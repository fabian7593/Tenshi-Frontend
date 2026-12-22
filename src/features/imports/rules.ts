/*
  The rules of the four steps of an import (spec 130, d6), without the browser or the backend so they can be tested:
  the first guess of the columns, when the import may start, and what the result says.
*/

export const IMPORTER_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;

/** The steps of the sheet, in order. */
export const STEPS = ["upload", "match", "preview", "import"] as const;
export type ImportStep = (typeof STEPS)[number];

/** field -> header of the file ("" = that field is not imported). */
export type ColumnChoice = Record<string, string>;

/** A field of the importer with the column of the file that fills it (null: none). */
export interface MatchedColumn {
  field: string;
  label: string;
  required: boolean;
  header: string | null;
}

/**
 * What a spreadsheet expects between two columns: a semicolon where the decimals go with a comma (most of Latin America
 * and Europe), a comma elsewhere. Any of them can be imported.
 */
export const delimiterFor = (locale: string): string =>
  new Intl.NumberFormat(locale).format(1.5).includes(",") ? ";" : ",";

/** An empty CSV with the columns of an importer, named as the screen names them. */
export function templateCsv(labels: readonly string[], delimiter: string): string {
  const cell = (text: string) =>
    text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  // The mark at the start makes a spreadsheet read the accents right
  return `\uFEFF${labels.map(cell).join(delimiter)}\r\n`;
}

/** The first guess, as the backend matched the headers by their names (the person changes what is wrong). */
export function choiceOf(columns: readonly MatchedColumn[]): ColumnChoice {
  return Object.fromEntries(columns.map((column) => [column.field, column.header ?? ""]));
}

/** The required fields without a column: the import cannot start until each one has one. */
export function missingFields(columns: readonly MatchedColumn[], choice: ColumnChoice): string[] {
  return columns
    .filter((column) => column.required && (choice[column.field] ?? "") === "")
    .map((column) => column.field);
}

/** Two fields from the same column of the file is almost always a mistake: the fields that share one. */
export function sharedColumns(choice: ColumnChoice): string[] {
  const seen = new Map<string, string[]>();
  for (const [field, header] of Object.entries(choice)) {
    if (header === "") continue;
    seen.set(header, [...(seen.get(header) ?? []), field]);
  }
  return [...seen.values()].filter((fields) => fields.length > 1).flat();
}

/** The import may start: every required field has a column, and the preview found at least one good row. */
export function canImport(preview: { missing: readonly string[]; good_rows: number }): boolean {
  return preview.missing.length === 0 && preview.good_rows > 0;
}

/** The import ended: it says what happened and the sheet stops asking. */
export const isFinished = (status: string): boolean =>
  status === "completed" || status === "failed";
