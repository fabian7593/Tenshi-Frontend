import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type {
  PlatformMargins,
  Reach,
  UsageQuery,
  UsageSummary,
  UsageTotals,
  UsefulView,
} from "../rules";

/**
 * The use of the AI, read from the backend: it decides who may read each reach, and leaves the cost and the models out for
 * the customers. Nothing is kept here.
 */

const totalsWire = z.object({
  calls: z.number(),
  errors: z.number(),
  total_tokens: z.number(),
  credits: z.number(),
  cost_usd: z.number().optional(),
});
const summaryWire = z.object({
  totals: totalsWire,
  rows: z.array(
    totalsWire.extend({
      key: z.string().nullable(),
      label: z.string().nullable(),
      credits_equivalent: z.number().nullish(),
    }),
  ),
});

const toTotals = (wire: z.infer<typeof totalsWire>): UsageTotals => ({
  requests: wire.calls,
  failed: wire.errors,
  tokens: wire.total_tokens,
  credits: wire.credits,
  costUsd: wire.cost_usd ?? null,
});

export type UsageGroup = "day" | "purpose" | "tier" | "user" | "model" | "organization";
type Asked = Pick<UsageQuery, "from" | "to" | "person">;

const askedOf = (reach: Reach, query: Asked) => ({
  scope: reach,
  from: query.from,
  to: query.to,
  // Only the company and the platform choose a person
  user_id: reach === "mine" ? undefined : (query.person ?? undefined),
});

/** `GET /ai/usage/summary`, grouped by [group]. */
export async function getUsage(
  session: SessionData,
  reach: Reach,
  group: UsageGroup,
  query: Asked,
): Promise<Result<UsageSummary, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/usage/summary",
    accessToken: session.at,
    query: { ...askedOf(reach, query), group_by: group },
    schema: envelope(summaryWire),
  });
  if (!result.ok) return result;
  const { totals, rows } = result.value.data;
  return ok({
    totals: toTotals(totals),
    rows: rows.map((row) => ({
      key: row.key,
      label: row.label,
      ...toTotals(row),
      ...(row.credits_equivalent === undefined
        ? {}
        : { creditsEquivalent: row.credits_equivalent }),
    })),
  });
}

const usefulWire = z.object({
  totals: z.object({ total: z.number(), useful_percent: z.number().nullable() }),
});

/** `GET /ai/feedback/summary`: how many answers people marked as useful. */
export async function getUseful(
  session: SessionData,
  reach: Reach,
  query: Asked,
): Promise<Result<UsefulView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/feedback/summary",
    accessToken: session.at,
    query: { ...askedOf(reach, query), group_by: "day" },
    schema: envelope(usefulWire),
  });
  if (!result.ok) return result;
  const { total, useful_percent: percent } = result.value.data.totals;
  return ok({ votes: total, percent });
}

const marginsWire = z.object({
  credit_value_usd: z.number().nullable(),
  min_margin_percent: z.number(),
  models: z.array(
    z.object({
      provider: z.string(),
      model: z.string(),
      local: z.boolean(),
      price: z.object({ since: z.string().nullish() }).nullable(),
      price_stale: z.boolean(),
      margin_percent: z.number().nullable(),
      status: z.enum(["active", "blocked"]),
    }),
  ),
});

/** `GET /ai/margins`: what a credit brings in and what each model leaves. Only the super admin, with the credits on. */
export async function getMargins(session: SessionData): Promise<Result<PlatformMargins, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/margins",
    accessToken: session.at,
    schema: envelope(marginsWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    usdPerCredit: wire.credit_value_usd,
    minPercent: wire.min_margin_percent,
    models: wire.models.map((model) => ({
      provider: model.provider,
      model: model.model,
      local: model.local,
      priceSince: model.price?.since?.slice(0, 10) ?? null,
      priceStale: model.price_stale,
      marginPercent: model.margin_percent,
      blocked: model.status === "blocked",
    })),
  });
}
