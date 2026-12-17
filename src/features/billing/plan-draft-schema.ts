import { z } from "zod";
import { AI_PLAN_PIECES } from "./plan-ai";
import { INTERVALS, PRICE_TYPES } from "./plan-rules";
import { METRIC_PERIODS, type PlanDraft, type PriceDraft } from "./plan-draft";

/**
 * Reads what the browser sent to a Server Action as a draft. The shapes are closed and the texts have a ceiling, so
 * nothing odd reaches the checks of `plan-draft.ts` (which still decide whether the draft can be sent).
 */

const text = (max: number) => z.string().max(max);

export const planDraftSchema: z.ZodType<PlanDraft> = z.object({
  name: text(500),
  code: text(200),
  description: text(5000),
  isPublic: z.boolean(),
  isDefault: z.boolean(),
  features: z.array(text(200)).max(200),
  members: text(20),
  clientWorkspaces: text(20),
  limits: z
    .array(z.object({ name: text(200), period: z.enum(METRIC_PERIODS), limit: text(20) }))
    .max(200),
  // What is kept and owed of each credit goes back as the plan had it: without it the backend would set it to 0
  credits: z
    .array(
      z.object({
        type: text(200),
        credits: text(20),
        rollover: z.number().int().min(0).optional(),
        overage: z.number().int().min(0).optional(),
      }),
    )
    .max(50),
  ai: z.object({
    advanced: z.boolean(),
    pieces: z.array(z.enum(AI_PLAN_PIECES)).max(AI_PLAN_PIECES.length),
    credits: text(20),
    rollover: text(20),
    overage: text(20),
    documents: text(20),
    storageMb: text(20),
  }),
});

export const priceDraftSchema: z.ZodType<PriceDraft> = z.object({
  type: z.enum(PRICE_TYPES),
  amount: text(40),
  perSeat: z.boolean(),
  interval: z.enum(INTERVALS),
  intervalCount: text(10),
  periodCount: text(10),
  trialDays: text(10),
});
