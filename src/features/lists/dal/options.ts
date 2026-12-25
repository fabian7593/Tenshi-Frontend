import "server-only";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { z } from "zod";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { FieldList, FieldLists, ListOption, ListSources } from "@/lib/lists";
import { hasModule, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { envelope, tenshi } from "@/lib/tenshi";

/**
 * The options of the fields that take them from a list of the platform (`x-list`). The screens that
 * `npm run tf -- generate feature` writes ask here for them: any person with a session may read them.
 */

interface Access {
  session: SessionData;
  context: SessionContext;
}

const optionsWire = z.array(
  z.object({ code: z.string(), name: z.string(), is_active: z.boolean() }),
);

/** `GET /udc/options?type=`: one call per list and page. `null`: no field uses it (404), or there was no answer. */
const readOptions = cache(async (token: string, type: string): Promise<ListOption[] | null> => {
  const result = await tenshi().request({
    path: "/udc/options",
    accessToken: token,
    query: { type },
    headers: await languageHeader(),
    schema: envelope(optionsWire),
  });
  if (!result.ok) return null;
  return result.value.data.map((option) => ({
    value: option.code,
    label: option.name,
    state: option.is_active ? "active" : "removed",
  }));
});

type Row = Readonly<Record<string, unknown>>;

/** The codes of `rows` that the list does not name: the screen says so in words, and never shows the code. */
function withUnknown(
  options: readonly ListOption[],
  codes: readonly unknown[],
  unknown: string,
): ListOption[] {
  const known = new Set(options.map((option) => option.value));
  const lost = new Set(
    codes.filter(
      (code): code is string => typeof code === "string" && code !== "" && !known.has(code),
    ),
  );
  return [
    ...options,
    ...[...lost].map((value) => ({ value, label: unknown, state: "unknown" as const })),
  ];
}

/**
 * The options of each field of `sources`, with a name for everything that `rows` have. Without the module `udc` nothing is
 * asked, and the screen says that the options cannot be read.
 */
export async function fieldLists(
  { session, context }: Access,
  sources: ListSources,
  rows: readonly Row[] = [],
): Promise<FieldLists> {
  const on = hasModule(context, "udc");
  const t = await getTranslations("ui.list");
  const entries = await Promise.all(
    Object.entries(sources).map(async ([field, type]): Promise<[string, FieldList]> => {
      const options = on ? await readOptions(session.at, type) : null;
      return [
        field,
        {
          ready: options !== null,
          options: withUnknown(
            options ?? [],
            rows.map((row) => row[field]),
            t("unknown"),
          ),
        },
      ];
    }),
  );
  return Object.fromEntries(entries);
}
