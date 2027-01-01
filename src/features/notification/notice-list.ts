import type { TableSpec, TableState } from "@/lib/table";
import { withSample } from "./notice-rules";
import type { VersionSource } from "./versions";

/**
 * The list of the notifications as a person reads it: one row per notification, in the language of who looks (not one per
 * language), with its title already written ("Your Pro plan is active", not `{title}`). The titles are read here and not in
 * the database, so the search and the order work on what is on the screen. Pure module.
 */

/** Whose text goes out: the original one, the original changed by the owner, or a notification the owner wrote. */
export const NOTICE_ORIGINS = ["original", "customized", "own"] as const;
export type NoticeOrigin = (typeof NOTICE_ORIGINS)[number];

export interface NoticeListRow {
  /** The version that opens: the one in the language of who looks, else the one of the default language. */
  id: string;
  title: string;
  type: string;
  origin: NoticeOrigin;
  byEmail: boolean;
}

export const NOTICE_TABLE: TableSpec = {
  sorts: ["title"],
  filters: ["type", "origin"],
  defaultSort: { sort: "title", order: "asc" },
};

function originOf(versions: readonly VersionSource[]): NoticeOrigin {
  if (versions.some((row) => row.customized === true)) return "customized";
  return versions.some((row) => row.is_system === true) ? "original" : "own";
}

/** One row per notification that can go out here. `reader`: the language of who looks; `main`: the default one of the platform. */
export function groupNotices(
  rows: readonly VersionSource[],
  reader: string,
  main: string,
): NoticeListRow[] {
  const byCode = new Map<string, VersionSource[]>();
  for (const row of rows) {
    if (row.id === null || row.id === undefined || row.in_use === false) continue;
    const code = row.code ?? "";
    byCode.set(code, [...(byCode.get(code) ?? []), row]);
  }
  return [...byCode.values()].flatMap((versions) => {
    const shown =
      versions.find((row) => row.language === reader) ??
      versions.find((row) => (row.language ?? main) === main) ??
      versions[0];
    if (shown === undefined) return [];
    const title = withSample(shown.subject ?? "", shown.variables ?? []).trim();
    return [
      {
        id: String(shown.id),
        title: title === "" ? (shown.code ?? "") : title,
        type: shown.type ?? "",
        origin: originOf(versions),
        byEmail: shown.required_send_email === true,
      },
    ];
  });
}

/** Without accents and in lowercase: "suscripcion" finds "Suscripción". */
const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** The page of the table: search, filters, order and page over the rows already grouped. */
export function pageOfNotices(
  rows: readonly NoticeListRow[],
  state: TableState,
  locale: string,
): { rows: NoticeListRow[]; total: number } {
  const wanted = plain(state.q);
  const { type, origin } = state.filters;
  const found = rows
    .filter(
      (row) =>
        (wanted === "" || plain(row.title).includes(wanted)) &&
        (type === undefined || row.type === type) &&
        (origin === undefined || row.origin === origin),
    )
    .toSorted((a, b) => a.title.localeCompare(b.title, locale));
  if (state.order === "desc") found.reverse();
  const start = (state.page - 1) * state.size;
  return { rows: found.slice(start, start + state.size), total: found.length };
}

/** The types there are, for the filter. */
export const typesOf = (rows: readonly NoticeListRow[]): string[] =>
  [...new Set(rows.map((row) => row.type).filter((type) => type !== ""))].toSorted();

/** A type of the project without words of its own: "ORDER_UPDATES" is read "Order updates". */
export const nameToWords = (name: string): string => {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
