import "server-only";
import type { SessionData } from "@/lib/session/payload";
import { getUsage, getUseful, type UsageGroup } from "./dal/usage";
import type { Reach, UsageQuery, UsageSummary, UsefulView } from "./rules";

/** Everything a page of the use shows, and its file. */
export interface UsageBoardData {
  days: UsageSummary;
  purposes: UsageSummary;
  tiers: UsageSummary;
  /** Only the company and the platform. */
  people: UsageSummary | null;
  /** Only where the customers see the models (or the platform). */
  models: UsageSummary | null;
  useful: UsefulView | null;
}

/** Reads the groups of a page together; `null` when the use itself cannot be read. A part that fails alone is left out. */
export async function loadUsage(
  session: SessionData,
  reach: Reach,
  query: UsageQuery,
): Promise<UsageBoardData | null> {
  const by = (group: UsageGroup) => getUsage(session, reach, group, query);
  const [days, purposes, tiers, people, models, useful] = await Promise.all([
    by("day"),
    by("purpose"),
    by("tier"),
    reach === "mine" ? null : by("user"),
    // 403 when the app does not show the models to its customers: then there is no such chart
    by("model"),
    getUseful(session, reach, query),
  ]);
  if (!days.ok || !purposes.ok || !tiers.ok) return null;
  return {
    days: days.value,
    purposes: purposes.value,
    tiers: tiers.value,
    people: people?.ok === true ? people.value : null,
    models: models.ok ? models.value : null,
    useful: useful.ok ? useful.value : null,
  };
}
