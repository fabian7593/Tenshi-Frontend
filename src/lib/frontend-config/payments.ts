import { z } from "zod";

/** `PAYMENTS`: what the checkout and the payments screens of the customer can be told. */
export const paymentsSchema = z
  .object({
    COUPONS: z
      .boolean()
      .default(true)
      .describe(
        "Shows the coupon field at the checkout and the coupons of the payments tab. The backend still decides: without the coupons module the field hides itself",
      ),
    MANUAL_REVIEW_HOURS: z
      .number()
      .int()
      .min(0)
      .max(720)
      .default(48)
      .describe(
        'How long, in hours, your team takes to review the receipt of a bank transfer. It is the promise written on the screen "in review"; 0 says no time',
      ),
  })
  .strict()
  .default({ COUPONS: true, MANUAL_REVIEW_HOURS: 48 });
