"use server";

import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { mayReadSearch, mayRebuildSearch } from "../access";
import { getSearch, rebuildSearch } from "../dal/search";
import type { SearchView } from "../search-rules";

export type SearchAnswer = { ok: true; search: SearchView } | { ok?: false; view: ErrorView };

const FORBIDDEN = { view: { kind: "forbidden" } } as const;

/** The state of the search now (the page asks again while the index is being rebuilt). */
export async function readSearchAction(): Promise<SearchAnswer> {
  const { context, session } = await requireContext();
  if (!mayReadSearch(context)) return FORBIDDEN;
  const result = await getSearch(session);
  return result.ok ? { ok: true, search: result.value } : { view: errorViewOf(result.error) };
}

/** Rebuilds the index; when somebody had started it already, it answers how that one goes. */
export async function rebuildSearchAction(): Promise<SearchAnswer> {
  const { context, session } = await requireContext();
  if (!mayRebuildSearch(context)) return FORBIDDEN;
  const started = await rebuildSearch(session);
  return started.ok ? readSearchAction() : { view: errorViewOf(started.error) };
}
