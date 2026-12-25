import "server-only";
import { z } from "zod";
import { languageHeader } from "@/lib/i18n/backend-language";
import { translationsWire, type TranslationsPatch } from "@/lib/i18n/translations";
import type { SessionData } from "@/lib/session/payload";
import { envelope, listEnvelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { EditableOption, PlatformList } from "../rules";

/** The calls of the platform to its lists of options (module `udc`). */

const listsWire = z.array(
  z.object({
    type: z.string(),
    name: z.string(),
    description: z.string().nullish(),
    items: z.number().int(),
    used: z.boolean(),
  }),
);

/** `GET /udc/lists`: every list, the ones a form uses first. */
export async function listLists(session: SessionData): Promise<Result<PlatformList[], ApiError>> {
  const result = await tenshi().request({
    path: "/udc/lists",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: envelope(listsWire),
  });
  if (!result.ok) return result;
  return ok(result.value.data.map((row) => ({ ...row, description: row.description ?? null })));
}

const optionWire = z.object({
  id: z.number().int(),
  name: z.string(),
  description: z.string().nullish(),
  translations: translationsWire.nullish(),
});

const PAGE_SIZE = 100;
/** The order of a list takes up to 1000 options. */
const MOST_PAGES = 10;

/** `GET /udc/get_all?type=`: all the options of a list, in their order. */
export async function listOptions(
  session: SessionData,
  type: string,
): Promise<Result<EditableOption[], ApiError>> {
  const options: EditableOption[] = [];
  for (let page = 1; page <= MOST_PAGES; page += 1) {
    const result = await tenshi().request({
      path: "/udc/get_all",
      accessToken: session.at,
      query: { type, page, size: PAGE_SIZE },
      schema: listEnvelope(optionWire),
    });
    if (!result.ok) return result;
    const rows = result.value.data;
    options.push(
      ...rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description ?? null,
        translations: row.translations ?? {},
      })),
    );
    if (rows.length < PAGE_SIZE) break;
  }
  return ok(options);
}

/** What the screen writes of an option. Nobody writes its code: the backend makes it, and it never changes. */
export interface OptionBody {
  type: string;
  name: string;
  description: string | null;
  translations?: TranslationsPatch;
}

/** `POST /udc/add` (no id) or `PUT /udc/edit?id=`. */
export function saveOption(
  session: SessionData,
  id: number | null,
  body: OptionBody,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    ...(id === null
      ? { method: "POST", path: "/udc/add" }
      : { method: "PUT", path: "/udc/edit", query: { id } }),
    accessToken: session.at,
    body,
    schema: envelope(z.unknown()),
  });
}

/** `DELETE /udc/delete?id=`: forms stop offering it; what has it keeps its name. */
export function removeOption(session: SessionData, id: number): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "DELETE",
    path: "/udc/delete",
    accessToken: session.at,
    query: { id },
    schema: envelope(z.unknown()),
  });
}

/** `PUT /udc/order`: the whole list, in the order people will see it. */
export function orderOptions(
  session: SessionData,
  type: string,
  ids: readonly number[],
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "PUT",
    path: "/udc/order",
    accessToken: session.at,
    body: { type, ids },
    schema: envelope(z.unknown()),
  });
}
