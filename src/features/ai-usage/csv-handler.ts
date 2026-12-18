import "server-only";
import { getTranslations } from "next-intl/server";
import { loadSessionContext } from "@/features/auth/server";
import { canOpen } from "@/lib/session";
import { readSession } from "@/lib/session/server";
import { csvCell } from "@/features/metrics";
import { getUsage, type UsageGroup } from "./dal/usage";
import { usageNames } from "./names";
import { ORG_USAGE_HREF, PLATFORM_USAGE_HREF, aiUsageNav, canSeeMyUsage } from "./nav";
import { parseUsageQuery, type Reach, type UsageRow } from "./rules";

const status = (code: number): Response => new Response(null, { status: code });
/** Put before the text so spreadsheet programs read the file as UTF-8. */
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** The groups of each file, in the order they are written. */
const GROUPS: Readonly<Record<Reach, readonly UsageGroup[]>> = {
  mine: ["day", "purpose", "tier"],
  organization: ["day", "purpose", "tier", "user"],
  platform: ["day", "purpose", "tier", "model", "organization", "user"],
};
const PAGES = { organization: ORG_USAGE_HREF, platform: PLATFORM_USAGE_HREF } as const;

/**
 * The use of a period as a CSV file, one row for each day, part of the app, level, person…, with its titles in the language
 * of the person. It is made on the server from the calls the page makes; the person is checked here and by the backend.
 */
export async function handleUsageCsv(url: URL, reach: Reach): Promise<Response> {
  const session = await readSession();
  if (session === null) return status(401);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  const allowed =
    reach === "mine"
      ? canSeeMyUsage(context.value)
      : canOpen(aiUsageNav, context.value, PAGES[reach]);
  if (!allowed) return status(403);
  const asked = parseUsageQuery(Object.fromEntries(url.searchParams), new Date());
  const query = reach === "organization" ? asked : { ...asked, person: null };
  const groups = GROUPS[reach];
  const [t, names, answers] = await Promise.all([
    getTranslations("aiUsage.file"),
    usageNames(),
    Promise.all(groups.map((group) => getUsage(session, reach, group, query))),
  ]);
  const nameOf = (group: UsageGroup, row: UsageRow): string => {
    if (group === "purpose") return names.areaOfPurpose(row.key);
    if (group === "tier") return names.tier(row.key);
    if (group === "model") return names.model(row.key);
    return row.label ?? (group === "day" ? (row.key ?? "") : t("none"));
  };
  const cost = reach === "platform";
  const lines: (string | number | null)[][] = [
    [
      t("group"),
      t("name"),
      t("requests"),
      t("failed"),
      t("tokens"),
      t("credits"),
      ...(cost ? [t("cost")] : []),
    ],
  ];
  for (const [index, group] of groups.entries()) {
    const answer = answers[index];
    if (answer?.ok !== true) return status(answer?.error.kind === "http" ? 502 : 503);
    for (const row of answer.value.rows)
      lines.push([
        t(`groups.${group}`),
        nameOf(group, row),
        row.requests,
        row.failed,
        row.tokens,
        row.credits,
        ...(cost ? [row.costUsd] : []),
      ]);
  }
  const body = `${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
  return new Response(BYTE_ORDER_MARK + body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="ai-usage-${query.from}_${query.to}.csv"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
