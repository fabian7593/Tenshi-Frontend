import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { AutoPayBody, AutoPayView } from "../auto-pay";

/**
 * What the wallet does by itself when the credits run out (backend 3.1.3): `GET` reads the choice and what may be
 * chosen, `PUT` chooses, `DELETE` turns it off and `POST /retry` charges again what failed. Multi-tenant: the backend
 * asks for `organization.billing`, and the member who chooses pays with their principal card.
 */

const autoPayWire = z.object({
  setting: z
    .object({
      mode: z.string().nullish(),
      is_active: z.boolean().optional(),
      pack_id: z.number().int().nullish(),
      threshold: z.number().nullish(),
      max_per_month: z.number().nullish(),
      overage_limit: z.number().nullish(),
      owed: z.number().nullish(),
      charges_this_month: z.number().nullish(),
      paused: z.boolean().optional(),
      pause_reason: z.string().nullish(),
    })
    .nullable(),
  options: z.object({
    top_up: z
      .object({ available: z.boolean(), max_per_month: z.number().int() })
      .partial()
      .optional(),
    overage: z.object({ available: z.boolean(), plan_max: z.number().int() }).partial().optional(),
    card: z
      .object({
        brand: z.string().nullish(),
        last4: z.string().nullish(),
        chargeable: z.boolean().optional(),
      })
      .nullish(),
  }),
});
type AutoPayWire = z.infer<typeof autoPayWire>;

function toView({ setting, options }: AutoPayWire): AutoPayView {
  const mode = setting?.mode === "top_up" || setting?.mode === "overage" ? setting.mode : null;
  return {
    mode,
    active: setting?.is_active ?? false,
    paused: setting?.paused ?? false,
    pauseReason: setting?.pause_reason ?? null,
    packId: setting?.pack_id ?? null,
    threshold: setting?.threshold ?? 0,
    maxPerMonth: setting?.max_per_month ?? 0,
    overageLimit: setting?.overage_limit ?? 0,
    owed: setting?.owed ?? 0,
    chargesThisMonth: setting?.charges_this_month ?? 0,
    topUpAvailable: options.top_up?.available ?? false,
    topUpMax: options.top_up?.max_per_month ?? 0,
    overageAvailable: options.overage?.available ?? false,
    overagePlanMax: options.overage?.plan_max ?? 0,
    card:
      options.card == null
        ? null
        : {
            brand: options.card.brand ?? null,
            last4: options.card.last4 ?? null,
            chargeable: options.card.chargeable ?? false,
          },
  };
}

/** `GET /me/credits/auto-pay`: what was chosen and what may be chosen. */
export async function getAutoPay(session: SessionData): Promise<Result<AutoPayView, ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits/auto-pay",
    accessToken: session.at,
    schema: envelope(autoPayWire),
  });
  return result.ok ? ok(toView(result.value.data)) : result;
}

/**
 * `PUT` (a way chosen) or `DELETE` (`null`: off; an overage owed is still charged when its month ends). The backend
 * answers 409 `no_payment_method` without a card it can charge, and 409 `auto_pay_unavailable` when the platform or the
 * plan does not offer the way.
 */
export async function saveAutoPay(
  session: SessionData,
  body: AutoPayBody | null,
): Promise<Result<AutoPayView, ApiError>> {
  const result = await tenshi().request({
    method: body === null ? "DELETE" : "PUT",
    path: "/me/credits/auto-pay",
    accessToken: session.at,
    ...(body === null ? {} : { body }),
    schema: envelope(autoPayWire),
  });
  return result.ok ? ok(toView(result.value.data)) : result;
}

/** `POST /me/credits/auto-pay/retry`: the payment that failed, charged again; the pause ends when it succeeds. */
export async function retryAutoPay(session: SessionData): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/me/credits/auto-pay/retry",
    accessToken: session.at,
    schema: envelope(z.unknown()),
  });
  return result.ok ? ok(null) : result;
}
