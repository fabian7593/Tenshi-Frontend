import "server-only";
import { getLocale } from "next-intl/server";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { getConfig } from "@/lib/config/server";
import {
  envelope,
  err,
  listEnvelope,
  ok,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { ProviderView } from "../payment-rules";
import type { PlanOptions } from "../plan-options";
import type { PlanView, PriceView } from "../plan-rules";
import { limitPeriodWire, planWire, toPlanView, toPriceView } from "./wire";

/**
 * The calls of the plans: the public price list (`GET /plans`, API key only, no session) and the admin routes of the
 * platform (`/plan/*`, `/plan_price/*`). The amounts are integers in minor units; the browser never sends one the web did
 * not convert from what the person typed.
 */

/** Tag of the cached public list: every change of a plan or price marks it stale. */
export const PLANS_TAG = "plans";

const publicListWire = envelope(
  z.object({
    plans: z.array(planWire),
    default_plan: z.string(),
    payment_providers: z.array(
      z.object({
        name: z.string(),
        flows: z.array(z.string()),
        renews_automatically: z.boolean().optional(),
        saves_card_for_trial: z.boolean().optional(),
        public_config: z.record(z.string(), z.string()).nullish(),
      }),
    ),
  }),
);

export interface PublicCatalog {
  plans: PlanView[];
  defaultPlan: string;
  /** The payment providers that are on (empty when the payments module is off): the checkout offers these. */
  providers: ProviderView[];
}

/**
 * The public list in one language: the backend answers the names and descriptions already translated (the original text
 * where there is no translation). Fails (throws) when it does not answer, so the failure is never kept in the cache.
 */
async function readPublic(locale: string): Promise<PublicCatalog> {
  const result = await tenshi().request({
    path: "/plans",
    schema: publicListWire,
    headers: { "accept-language": locale },
  });
  if (!result.ok) throw new Error(result.error.kind);
  return {
    plans: result.value.data.plans.map(toPlanView),
    defaultPlan: result.value.data.default_plan,
    providers: result.value.data.payment_providers.map((provider) => ({
      name: provider.name,
      flows: provider.flows,
      renewsAutomatically: provider.renews_automatically ?? false,
      savesCardForTrial: provider.saves_card_for_trial ?? false,
      publicConfig: provider.public_config ?? null,
    })),
  };
}

let fetchPublic: ((locale: string) => Promise<PublicCatalog>) | null = null;

/**
 * The cached reader, one entry per LANGUAGE (the argument is part of the key), so nobody reads the prices in the language
 * of the visitor before. Made on first use, not at load, because the time it is kept comes from the environment
 * (`TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`, 30 by default); a change in the platform marks every language stale at once.
 */
function cachedPublic(): (locale: string) => Promise<PublicCatalog> {
  fetchPublic ??= unstable_cache(readPublic, ["public-plans"], {
    revalidate: getConfig().plansRevalidateSeconds,
    tags: [PLANS_TAG],
  });
  return fetchPublic;
}

/**
 * The plans anyone can see on the price page, in the language of the page. The result is kept for a short time and
 * refreshed after a change.
 */
export async function loadPublicPlans(): Promise<Result<PublicCatalog, ApiError>> {
  const locale = await getLocale();
  try {
    return ok(await cachedPublic()(locale));
  } catch {
    return err({
      kind: "network",
      requestId: "public-plans",
      message: "the plans could not be read",
    });
  }
}

function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number> } = {},
): Promise<Result<Output<S>, ApiError>> {
  return tenshi().request({ method, path, accessToken: session.at, schema, ...options });
}

const optionWire = {
  name: z.string(),
  description: z.string().nullable(),
  group: z.string(),
  declared: z.boolean(),
  available: z.boolean(),
};
const optionsWire = envelope(
  z.object({
    groups: z.array(z.object({ key: z.string(), name: z.string() })),
    features: z.array(z.object({ code: z.string(), ...optionWire })),
    limits: z.array(
      z.object({
        metric: z.string(),
        period: limitPeriodWire,
        ...optionWire,
        when_empty: z.enum(["unlimited", "none", "default"]),
        default_value: z.number().nullable(),
        max: z.number().nullable(),
      }),
    ),
    credit_types: z.array(z.object({ type: z.string(), ...optionWire })),
  }),
);

/** `GET /plan/options`: what a plan can include, by name, in the language of the page (the lists of the editor). */
export async function getPlanOptions(session: SessionData): Promise<Result<PlanOptions, ApiError>> {
  const result = await tenshi().request({
    path: "/plan/options",
    accessToken: session.at,
    schema: optionsWire,
    headers: { "accept-language": await getLocale() },
  });
  if (!result.ok) return result;
  const { groups, features, limits, credit_types: credits } = result.value.data;
  return ok({
    groups,
    features,
    limits: limits.map(({ when_empty: whenEmpty, default_value: defaultValue, ...item }) => ({
      ...item,
      whenEmpty,
      defaultValue,
    })),
    credits,
  });
}

/** `GET /plan/get_all`: every plan (also archived and private) with its prices and how many subscriptions use it. */
export async function listPlans(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: PlanView[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/plan/get_all", listEnvelope(planWire), { query });
  if (!result.ok) return result;
  return ok({
    rows: result.value.data.map(toPlanView),
    total: result.value.pagination?.total ?? result.value.data.length,
  });
}

/** `GET /plan/get`: one plan with every price. */
export async function getPlan(
  session: SessionData,
  id: number,
): Promise<Result<PlanView, ApiError>> {
  const result = await call(session, "GET", "/plan/get", envelope(planWire), { query: { id } });
  return result.ok ? ok(toPlanView(result.value.data)) : result;
}

/** `POST /plan/add` or `PUT /plan/edit?id=`: the plan as it is stored afterwards. */
export async function savePlan(
  session: SessionData,
  id: number | null,
  body: Record<string, unknown>,
): Promise<Result<PlanView, ApiError>> {
  const result =
    id === null
      ? await call(session, "POST", "/plan/add", envelope(planWire), { body })
      : await call(session, "PUT", "/plan/edit", envelope(planWire), { query: { id }, body });
  return result.ok ? ok(toPlanView(result.value.data)) : result;
}

/** `POST /plan/archive?id=`: the plan is not sold any more; whoever has it keeps it. */
export async function archivePlan(
  session: SessionData,
  id: number,
): Promise<Result<PlanView, ApiError>> {
  const result = await call(session, "POST", "/plan/archive", envelope(planWire), {
    query: { id },
    body: {},
  });
  return result.ok ? ok(toPlanView(result.value.data)) : result;
}

const priceAdminWire = envelope(
  planWire.shape.prices.element.extend({ plan_id: z.number().int() }),
);

/** `POST /plan_price/add` (no id) or `PUT /plan_price/edit?id=` (only a price nobody used). */
export async function savePrice(
  session: SessionData,
  id: number | null,
  body: Record<string, unknown>,
): Promise<Result<PriceView, ApiError>> {
  const result =
    id === null
      ? await call(session, "POST", "/plan_price/add", priceAdminWire, { body })
      : await call(session, "PUT", "/plan_price/edit", priceAdminWire, { query: { id }, body });
  return result.ok ? ok(toPriceView(result.value.data)) : result;
}

/** `POST /plan_price/archive?id=`: the price is not sold any more; the subscriptions on it keep it. */
export async function archivePrice(
  session: SessionData,
  id: number,
): Promise<Result<PriceView, ApiError>> {
  const result = await call(session, "POST", "/plan_price/archive", priceAdminWire, {
    query: { id },
    body: {},
  });
  return result.ok ? ok(toPriceView(result.value.data)) : result;
}
