import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { ModelView } from "../pick-rules";
import type { AiFeaturesView, TierView } from "../rules";

/**
 * What the AI screens read about the AI itself: the pieces a person finds (`GET /ai/features`), the levels the company may
 * use (`GET /ai/tiers`) and, for the platform, the margins (`GET /ai/margins`). The backend decides each of them.
 */

const pieceState = z.enum(["on", "off", "not_in_plan"]);

const featuresWire = z.object({
  plan: z.string().nullish(),
  features: z.record(z.string(), pieceState),
  search_mode: z.enum(["hybrid", "keywords"]),
  by_plan: z.array(z.string()).optional(),
  free_plan_paid_models: z.enum(["packs", "never"]),
});

/** `GET /ai/features`. */
export async function getAiFeatures(
  session: SessionData,
): Promise<Result<AiFeaturesView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/features",
    accessToken: session.at,
    schema: envelope(featuresWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    plan: wire.plan ?? null,
    pieces: wire.features,
    searchMode: wire.search_mode,
    byPlan: wire.by_plan ?? [],
    freePlanPaidModels: wire.free_plan_paid_models,
  });
}

const tiersWire = z.object({
  plan: z.string().nullish(),
  tiers: z.array(
    z.object({ tier: z.string(), available: z.boolean(), reason: z.string().nullish() }),
  ),
  // Only with `AI.CHAT.PICKER` "models": the models a person picks from
  models: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        multiplier: z.number().nullish(),
        available: z.boolean(),
        app: z.boolean().optional(),
      }),
    )
    .nullish(),
});

/** `GET /ai/tiers`: the levels of AI the plan of the company may use now, and the models (`null` while the app hides them). */
export async function getAiTiers(
  session: SessionData,
): Promise<Result<{ levels: TierView[]; models: ModelView[] | null }, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/tiers",
    accessToken: session.at,
    schema: envelope(tiersWire),
  });
  if (!result.ok) return result;
  const { tiers, models } = result.value.data;
  return ok({
    levels: tiers.map((tier) => ({
      tier: tier.tier,
      available: tier.available,
      reason: tier.reason ?? null,
    })),
    models:
      models?.map((model) => ({
        id: model.id,
        name: model.name,
        multiplier: model.multiplier ?? null,
        available: model.available,
        app: model.app !== false,
      })) ?? null,
  });
}

const marginsWire = z.object({
  worst_usd_per_credit: z.number(),
  worst_usd_per_credit_standard: z.number(),
  plan_max_percent: z.number(),
  plans: z.array(
    z.object({
      plan_id: z.number().int(),
      lifetime: z.boolean(),
      price_usd: z.number().nullable(),
      credits: z.number(),
      max_ai_cost_usd: z.number(),
      advanced_ai: z.boolean().optional(),
      free_models_only: z.boolean().optional(),
    }),
  ),
});

/** The margins the plan editor needs: the worst cost of a credit, the limit, and the AI cost of each saved plan. */
export interface MarginsReport {
  worstUsdPerCredit: number;
  /** The same for a plan without the advanced level. */
  worstUsdPerCreditStandard: number;
  planMaxPercent: number;
  plans: ReadonlyMap<
    number,
    {
      priceUsd: number | null;
      lifetime: boolean;
      credits: number;
      maxAiCostUsd: number;
      advancedAi: boolean;
      freeModelsOnly: boolean;
    }
  >;
}

/** `GET /ai/margins`: only the super admin; 409 while the module credits is off. */
export async function getAiMargins(session: SessionData): Promise<Result<MarginsReport, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/margins",
    accessToken: session.at,
    schema: envelope(marginsWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    worstUsdPerCredit: wire.worst_usd_per_credit,
    worstUsdPerCreditStandard: wire.worst_usd_per_credit_standard,
    planMaxPercent: wire.plan_max_percent,
    // One entry for each price of a plan: the one that leaves the least is the one that counts, so it is written last
    plans: new Map(
      [...wire.plans]
        .sort((a, b) => (b.price_usd ?? 0) - (a.price_usd ?? 0))
        .map((plan) => [
          plan.plan_id,
          {
            priceUsd: plan.price_usd,
            lifetime: plan.lifetime,
            credits: plan.credits,
            maxAiCostUsd: plan.max_ai_cost_usd,
            advancedAi: plan.advanced_ai ?? false,
            freeModelsOnly: plan.free_models_only ?? false,
          },
        ]),
    ),
  });
}
