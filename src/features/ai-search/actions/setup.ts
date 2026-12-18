"use server";

import { getAiFeatures, getMyCalls } from "@/features/ai/server";
import { peekContext } from "@/features/auth/server";
import { hasWallet } from "@/features/credits/server";
import { mayAsk, mayReadSources, maySearch } from "../access";
import { usualCost, type SearchSetup } from "../rules";

/**
 * What Ctrl+K may offer of the AI here, asked when it is opened. `null` when there is nothing or the backend cannot be read:
 * the palette is then the one of always. It never takes the person to sign in (the palette asks it by itself).
 */
export async function searchSetupAction(): Promise<SearchSetup | null> {
  const access = await peekContext();
  if (access === null) return null;
  const { session, context } = access;
  const [asks, searches] = [mayAsk(context), maySearch(context)];
  if (!asks && !searches) return null;
  const [features, calls] = await Promise.all([
    getAiFeatures(session),
    asks && searches && hasWallet(context) ? getMyCalls(session, context.user.id) : null,
  ]);
  if (!features.ok) return null;
  const { pieces } = features.value;
  return {
    ask: asks && pieces.chat === "on",
    search: searches ? (pieces.search ?? "off") : "off",
    byMeaning: features.value.searchMode === "hybrid",
    sources: mayReadSources(context) && pieces.sources !== "off",
    cost: hasWallet(context)
      ? ((calls?.ok === true ? usualCost(calls.value) : null) ?? "paid")
      : "free",
  };
}
