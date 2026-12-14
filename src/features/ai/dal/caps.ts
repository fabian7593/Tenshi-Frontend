import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { AutoPayView, CapChange, CapsView } from "../rules";

/**
 * The monthly caps of AI credits (`GET` and `PUT /me/credits/caps`, backend 3.1.5) and the summary of what happens when
 * the credits run out (`GET /me/credits/auto-pay`, 3.1.3). The backend shows the roles and people only below the level
 * of who asks, and refuses (403) any other. The caps say the language of the page: the names of the roles Tenshi ships
 * come in it.
 */

const capsWire = z.object({
  enabled: z.boolean(),
  month: z.string(),
  resets_at: z.string(),
  mine: z.object({ limit: z.number().nullable(), source: z.string().nullable(), used: z.number() }),
  wallet: z.object({ limit: z.number().nullable(), used: z.number() }).nullable(),
  roles: z
    .array(
      z.object({
        code: z.string(),
        name: z.string(),
        level: z.number(),
        monthly_credits: z.number().nullable(),
      }),
    )
    .nullable(),
  people: z
    .array(
      z.object({
        user_id: z.union([z.string(), z.number()]),
        name: z.string().nullish(),
        email: z.string().nullish(),
        role_code: z.string().nullish(),
        monthly_credits: z.number(),
        used: z.number(),
      }),
    )
    .nullable(),
});

const toCaps = (wire: z.infer<typeof capsWire>): CapsView => ({
  enabled: wire.enabled,
  month: wire.month,
  resetsAt: wire.resets_at,
  mine: wire.mine,
  wallet: wire.wallet,
  roles:
    wire.roles?.map((role) => ({
      code: role.code,
      name: role.name,
      level: role.level,
      monthlyCredits: role.monthly_credits,
    })) ?? null,
  people:
    wire.people?.map((person) => ({
      userId: String(person.user_id),
      name: person.name ?? "",
      email: person.email ?? "",
      roleCode: person.role_code ?? "",
      monthlyCredits: person.monthly_credits,
      used: person.used,
    })) ?? null,
});

/** `GET /me/credits/caps`. */
export async function getCaps(session: SessionData): Promise<Result<CapsView, ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits/caps",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: envelope(capsWire),
  });
  return result.ok ? ok(toCaps(result.value.data)) : result;
}

/** `PUT /me/credits/caps`: one cap; `null` removes it. Answers the caps as `GET` does. */
export async function setCap(
  session: SessionData,
  change: CapChange,
): Promise<Result<CapsView, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/me/credits/caps",
    accessToken: session.at,
    headers: await languageHeader(),
    body: {
      scope: change.scope,
      ...(change.subject === null ? {} : { subject: change.subject }),
      monthly_credits: change.monthlyCredits,
    },
    schema: envelope(capsWire),
  });
  return result.ok ? ok(toCaps(result.value.data)) : result;
}

const autoPayWire = z.object({
  setting: z
    .object({
      mode: z.string().nullish(),
      is_active: z.boolean().optional(),
      pack_id: z.number().int().nullish(),
      threshold: z.number().nullish(),
      max_per_month: z.number().nullish(),
      overage_limit: z.number().nullish(),
      paused: z.boolean().optional(),
    })
    .nullable(),
  options: z.object({
    top_up: z.object({ available: z.boolean() }).partial().optional(),
    overage: z.object({ available: z.boolean() }).partial().optional(),
    card: z.object({ brand: z.string().nullish(), last4: z.string().nullish() }).nullish(),
  }),
});

/** `GET /me/credits/auto-pay`, summed up: the company screen shows it; the usage screen changes it. */
export async function getAutoPay(session: SessionData): Promise<Result<AutoPayView, ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits/auto-pay",
    accessToken: session.at,
    schema: envelope(autoPayWire),
  });
  if (!result.ok) return result;
  const { setting, options } = result.value.data;
  const mode = setting?.mode === "top_up" || setting?.mode === "overage" ? setting.mode : null;
  return ok({
    mode,
    active: setting?.is_active ?? false,
    paused: setting?.paused ?? false,
    packId: setting?.pack_id ?? null,
    threshold: setting?.threshold ?? 0,
    maxPerMonth: setting?.max_per_month ?? 0,
    overageLimit: setting?.overage_limit ?? 0,
    topUpAvailable: options.top_up?.available ?? false,
    overageAvailable: options.overage?.available ?? false,
    card:
      options.card == null
        ? null
        : { brand: options.card.brand ?? null, last4: options.card.last4 ?? null },
  });
}
