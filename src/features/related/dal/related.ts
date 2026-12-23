import "server-only";
import { z } from "zod";
import { can, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { envelope, listEnvelope, tenshi } from "@/lib/tenshi";
import type {
  RelatedChoices,
  RelatedNames,
  RelatedOption,
  RelatedSource,
  RelatedSources,
} from "@/lib/related";

/**
 * The rows of another table that a screen names or lets a person choose (the service of an appointment). A person never
 * reads nor writes an id: the screens that `npm run tf -- generate feature` writes ask here for the names.
 */

interface Access {
  session: SessionData;
  context: SessionContext;
}

/** How many rows the list shows before anyone writes in its search box. */
const FIRST_ROWS = 50;
/** The largest page of the list conventions: with it, one call names every row of a small table. */
const MANY_ROWS = 200;

const rowSchema = z.looseObject({ id: z.union([z.string(), z.number()]) });

function optionOf(row: z.infer<typeof rowSchema>, source: RelatedSource): RelatedOption {
  const text = row[source.label];
  const label =
    typeof text === "string" ? text.trim() : typeof text === "number" ? String(text) : "";
  return { value: String(row.id), label: label === "" ? `#${String(row.id)}` : label };
}

async function page(
  session: SessionData,
  source: RelatedSource,
  query: Record<string, string | number>,
): Promise<RelatedOption[] | null> {
  const result = await tenshi().request({
    path: source.list,
    accessToken: session.at,
    query,
    schema: listEnvelope(rowSchema),
  });
  return result.ok ? result.value.data.map((row) => optionOf(row, source)) : null;
}

async function oneRow(
  session: SessionData,
  source: RelatedSource,
  id: string,
): Promise<RelatedOption | null> {
  if (source.get === null) return null;
  const result = await tenshi().request({
    path: source.get,
    accessToken: session.at,
    query: { id },
    schema: envelope(rowSchema),
  });
  return result.ok ? optionOf(result.value.data, source) : null;
}

/** The rows that match what the person writes; `null` when they may not see that table or the backend did not answer. */
export async function searchRelated(
  { session, context }: Access,
  source: RelatedSource | undefined,
  text: string,
): Promise<RelatedOption[] | null> {
  if (source === undefined || !can(context, source.permission)) return null;
  const q = text.trim().slice(0, 100);
  return page(session, source, { page: 1, size: FIRST_ROWS, ...(q === "" ? {} : { q }) });
}

type Row = Readonly<Record<string, unknown>>;

const idOf = (value: unknown): string | null =>
  (typeof value === "string" && value !== "") || typeof value === "number" ? String(value) : null;

/** The names of the rows that `rows` point to. A table the person may not see gives no names, never an error. */
export async function relatedNames(
  { session, context }: Access,
  sources: RelatedSources,
  rows: readonly Row[],
): Promise<RelatedNames> {
  const entries = await Promise.all(
    Object.entries(sources).map(async ([field, source]) => {
      const ids = new Set(rows.map((row) => idOf(row[field])).filter((id) => id !== null));
      if (ids.size === 0 || !can(context, source.permission)) return [field, {}] as const;
      const many =
        ids.size === 1 && source.get !== null
          ? []
          : ((await page(session, source, { page: 1, size: MANY_ROWS })) ?? []);
      const found = new Map(many.map((option) => [option.value, option.label]));
      const missing = [...ids].filter((id) => !found.has(id));
      const others = await Promise.all(missing.map((id) => oneRow(session, source, id)));
      for (const option of others) if (option !== null) found.set(option.value, option.label);
      return [
        field,
        Object.fromEntries(
          [...ids].flatMap((id) => (found.has(id) ? [[id, found.get(id) ?? ""]] : [])),
        ),
      ] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/** What a form offers when it opens: the first rows of each table, and always the one `row` already has. */
export async function relatedChoices(
  access: Access,
  sources: RelatedSources,
  row?: Row,
): Promise<RelatedChoices> {
  const [names, ...lists] = await Promise.all([
    relatedNames(access, sources, row === undefined ? [] : [row]),
    ...Object.values(sources).map((source) => searchRelated(access, source, "")),
  ]);
  return Object.fromEntries(
    Object.keys(sources).map((field, index) => {
      const first = lists[index] ?? [];
      const current = Object.entries(names[field] ?? {}).map(([value, label]) => ({
        value,
        label,
      }));
      return [
        field,
        [
          ...current.filter((option) => first.every((item) => item.value !== option.value)),
          ...first,
        ],
      ];
    }),
  );
}
