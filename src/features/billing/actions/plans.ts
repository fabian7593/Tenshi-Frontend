"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getLocale } from "next-intl/server";
import type { ErrorView } from "@/lib/api-error";
import { translationsPatchSchema } from "@/lib/i18n/translations";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { archivePlan, archivePrice, PLANS_TAG, savePlan, savePrice } from "../dal/plans";
import { decimalSeparator, minorDigits } from "../money";
import { checkPrice, draftIssues, planBody } from "../plan-draft";
import { planDraftSchema, priceDraftSchema } from "../plan-draft-schema";
import { planRefusal } from "../plan-errors";
import type { PlanState, PriceState } from "../state";

/**
 * The actions of the plans and prices of the platform. Each one asks the session for its permission first (hiding a
 * button is comfort; this is the closed door), reads and checks what the browser sent, converts the typed amount to
 * minor units once, and lets the backend judge again. A failure comes back as codes, never as the `info` of the backend.
 * Every success marks the public price list stale, so `/pricing` shows the change.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

/** The whole plan list and the public price page are read again after a change. */
function changed(): void {
  revalidatePath("/platform/plans", "layout");
  revalidateTag(PLANS_TAG, { expire: 0 });
}

/** A plan id from the browser: a positive whole number. */
const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

/**
 * Creates a plan (`id` is `null`; needs `plan.create`) or edits one (`plan.update`; its code never changes). `translations` has
 * only the texts that changed in other languages (`null`: none did), because the backend merges them with what it has.
 */
export async function savePlanAction(
  id: number | null,
  draft: unknown,
  translations: unknown,
): Promise<PlanState> {
  const { session, context } = await requireContext();
  if (!can(context, id === null ? "plan.create" : "plan.update")) return { view: FORBIDDEN };
  const parsed = planDraftSchema.safeParse(draft);
  const texts = translationsPatchSchema.nullable().safeParse(translations);
  if (!parsed.success || !texts.success || (id !== null && !isId(id))) return { view: INVALID };
  const issues = draftIssues(parsed.data, id === null);
  if (issues.length > 0) return { view: { kind: "refused", issues } };
  const result = await savePlan(session, id, {
    ...planBody(parsed.data, id === null),
    ...(texts.data === null ? {} : { translations: texts.data }),
  });
  if (!result.ok)
    return { view: planRefusal(id === null ? "createPlan" : "editPlan", result.error) };
  changed();
  return { ok: true, plan: { id: result.value.id, code: result.value.code } };
}

/** Stops selling a plan (`POST /plan/archive`); whoever has it keeps it. Needs `plan.update`. */
export async function archivePlanAction(id: number): Promise<PlanState> {
  const { session, context } = await requireContext();
  if (!can(context, "plan.update")) return { view: FORBIDDEN };
  if (!isId(id)) return { view: INVALID };
  const result = await archivePlan(session, id);
  if (!result.ok) return { view: planRefusal("archivePlan", result.error) };
  changed();
  return { ok: true, plan: { id: result.value.id, code: result.value.code } };
}

/**
 * Adds a price to a plan (`priceId` is `null`; needs `plan_price.create`) or changes one nobody used yet
 * (`plan_price.update`). The amount arrives as the text that was typed and is converted here, once, for the language of
 * the person; a price in use answers `price_in_use`: it is archived and a new one is made.
 */
export async function savePriceAction(
  planId: number,
  priceId: number | null,
  draft: unknown,
  currency: string,
): Promise<PriceState> {
  const { session, context } = await requireContext();
  if (!can(context, priceId === null ? "plan_price.create" : "plan_price.update"))
    return { view: FORBIDDEN };
  const parsed = priceDraftSchema.safeParse(draft);
  if (!parsed.success || !isId(planId) || (priceId !== null && !isId(priceId)))
    return { view: INVALID };
  if (!/^[A-Z]{3}$/.test(currency)) return { view: INVALID };
  const checked = checkPrice(parsed.data, {
    planId,
    currency,
    decimal: decimalSeparator(await getLocale()),
    digits: minorDigits(currency),
  });
  if (!checked.ok) return { view: { kind: "refused", issues: checked.issues } };
  const result = await savePrice(session, priceId, checked.body);
  if (!result.ok)
    return { view: planRefusal(priceId === null ? "createPrice" : "editPrice", result.error) };
  changed();
  return { ok: true, price: result.value };
}

/** Stops selling a price (`POST /plan_price/archive`); the subscriptions on it keep it. Needs `plan_price.update`. */
export async function archivePriceAction(priceId: number): Promise<PriceState> {
  const { session, context } = await requireContext();
  if (!can(context, "plan_price.update")) return { view: FORBIDDEN };
  if (!isId(priceId)) return { view: INVALID };
  const result = await archivePrice(session, priceId);
  if (!result.ok) return { view: planRefusal("archivePrice", result.error) };
  changed();
  return { ok: true, price: result.value };
}
