import { z } from "zod";
import { DISCOUNT_TYPES, DURATIONS, type CouponDraft } from "./coupon-admin-rules";

/**
 * Reads what the browser sent to a Server Action as a draft of a coupon. The shape is closed and the texts have a
 * ceiling, so nothing odd reaches the checks of `coupon-admin-rules.ts` (which still decide whether it can be sent).
 */

const text = (max: number) => z.string().max(max);

export const couponDraftSchema: z.ZodType<CouponDraft> = z.object({
  code: text(200),
  name: text(500),
  discountType: z.enum(DISCOUNT_TYPES),
  percentOff: text(20),
  amountOff: text(40),
  currency: text(10),
  duration: z.enum(DURATIONS),
  periods: text(20),
  maxRedemptions: text(20),
  maxPerOwner: text(20),
  expiresDay: text(20),
  plans: z.array(text(60)).max(200),
});

/** The price ids a coupon already points to (the editor keeps them as they are). */
export const priceIdsSchema = z.array(z.number().int().positive()).max(500);
