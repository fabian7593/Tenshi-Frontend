import { z } from "zod";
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
  limits: z
    .array(z.object({ name: text(200), period: z.enum(METRIC_PERIODS), limit: text(20) }))
    .max(200),
  credits: z.array(z.object({ type: text(200), credits: text(20) })).max(50),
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
