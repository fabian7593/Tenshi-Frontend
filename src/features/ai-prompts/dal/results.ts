import "server-only";
import { z } from "zod";
import type { SessionData } from "@/lib/session/payload";
import { envelope, tenshi } from "@/lib/tenshi";
import { resultPeriod, resultsOf, type VersionResult } from "../results-rules";

/** How the versions of a prompt do, for who sees the whole platform: what they spend, how long they take and how useful they are. */

const usageWire = z.object({
  rows: z.array(
    z.object({
      key: z.string().nullable(),
      calls: z.number(),
      errors: z.number(),
      credits: z.number(),
      average_ms: z.number(),
    }),
  ),
});
const votesWire = z.object({
  rows: z.array(
    z.object({
      key: z.string().nullable(),
      total: z.number(),
      useful_percent: z.number().nullable(),
    }),
  ),
});

/**
 * `GET /ai/usage/summary` and `GET /ai/feedback/summary`, by version, of the last days. `null`: the use cannot be read
 * now. The votes are a piece of the AI that an app may have off: then nobody has voted, and the rest is still shown.
 */
export async function getResults(
  session: SessionData,
  key: string,
  now: Date,
): Promise<VersionResult[] | null> {
  const query = { scope: "platform", group_by: "prompt", ...resultPeriod(now) };
  const [usage, votes] = await Promise.all([
    tenshi().request({
      path: "/ai/usage/summary",
      query,
      accessToken: session.at,
      schema: envelope(usageWire),
    }),
    tenshi().request({
      path: "/ai/feedback/summary",
      query: { ...query, prompt_key: key },
      accessToken: session.at,
      schema: envelope(votesWire),
    }),
  ]);
  if (!usage.ok) return null;
  return resultsOf(key, usage.value.data.rows, votes.ok ? votes.value.data.rows : []);
}
