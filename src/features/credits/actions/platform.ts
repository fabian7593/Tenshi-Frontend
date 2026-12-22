"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { translationsPatchSchema } from "@/lib/i18n/translations";
import { can } from "@/lib/session";
import { loadBilling, requireContext } from "@/features/auth/server";
import { decimalSeparator, minorDigits, toMinorUnits } from "@/features/billing/server";
import {
  adjustWallet,
  deletePack,
  deleteRate,
  saveActionPrice,
  savePack,
  saveRate,
} from "../dal/platform";
import { ACTION_CREDITS_MAX, ACTION_DESCRIPTION_MAX, ACTION_NAME_MAX, parseAdjust } from "../rules";
import { CREDIT_PERMISSIONS as P, type CreditsState } from "../state";

/**
 * The actions of the platform on the credits: the packs, the rates and the adjust of a wallet. Each one asks the session for
 * its permission first (hiding a button is comfort; this is the closed door), checks what the browser sent, and lets the
 * backend judge again. A failure comes back as codes, never as the `info` of the backend.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };
const KEY = /^[A-Za-z0-9._-]{8,64}$/;

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2 ** 31;

const packDraft = z.object({
  name: z.string().trim().min(1).max(150),
  credits: z
    .number()
    .int()
    .positive()
    .max(2 ** 31),
  price: z.string().max(20),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(-1_000_000).max(1_000_000),
});

const rateDraft = z.object({
  provider: z.string().trim().min(1).max(50),
  model: z.string().trim().min(1).max(150),
  inputPerMillion: z
    .number()
    .int()
    .min(0)
    .max(2 ** 31),
  outputPerMillion: z
    .number()
    .int()
    .min(0)
    .max(2 ** 31),
  cachedInputPerMillion: z
    .number()
    .int()
    .min(0)
    .max(2 ** 31)
    .nullable(),
});

const actionPriceDraft = z.object({
  name: z.string().trim().min(1).max(ACTION_NAME_MAX),
  description: z.string().trim().max(ACTION_DESCRIPTION_MAX),
  credits: z.number().int().min(0).max(ACTION_CREDITS_MAX),
  isActive: z.boolean(),
});

const translationsChange = translationsPatchSchema.nullable();

function changed(): void {
  revalidatePath("/platform/credit-packs");
  revalidatePath("/platform/credit-rates");
  revalidatePath("/platform/credit-prices");
}

/**
 * Makes a pack (`id` is `null`; `credit_pack.create`) or edits one (`credit_pack.update`: name, active and order only).
 * `translations` has only the names that changed in other languages (`null`: none did): the backend merges them.
 */
export async function savePackAction(
  id: number | null,
  draft: unknown,
  translations: unknown,
): Promise<CreditsState> {
  const { session, context } = await requireContext();
  const creating = id === null;
  if (!can(context, creating ? P.packCreate : P.packUpdate)) return { view: FORBIDDEN };
  const parsed = packDraft.safeParse(draft);
  const texts = translationsChange.safeParse(translations);
  if (!parsed.success || !texts.success || (!creating && !isId(id))) return { view: INVALID };
  const data = parsed.data;
  let body: Record<string, unknown> = {
    name: data.name,
    is_active: data.isActive,
    sort_order: data.sortOrder,
    ...(texts.data === null ? {} : { translations: texts.data }),
  };
  if (creating) {
    // The one currency of the project: nobody chooses another one, and the backend refuses another one
    const { currency } = await loadBilling();
    const price = toMinorUnits(
      data.price,
      decimalSeparator(await getLocale()),
      minorDigits(currency),
    );
    if (price === null || price <= 0) return { view: INVALID };
    body = { ...body, credits: data.credits, price, currency };
  }
  const result = await savePack(session, id, body);
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Deletes a pack (`credit_pack.delete`); a pack that was sold is deactivated instead. */
export async function deletePackAction(id: number): Promise<CreditsState> {
  const { session, context } = await requireContext();
  if (!can(context, P.packDelete)) return { view: FORBIDDEN };
  if (!isId(id)) return { view: INVALID };
  const result = await deletePack(session, id);
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Makes a rate (`ai_credit_rate.create`) or edits the numbers of one (`ai_credit_rate.update`). */
export async function saveRateAction(id: number | null, draft: unknown): Promise<CreditsState> {
  const { session, context } = await requireContext();
  const creating = id === null;
  if (!can(context, creating ? P.rateCreate : P.rateUpdate)) return { view: FORBIDDEN };
  const parsed = rateDraft.safeParse(draft);
  if (!parsed.success || (!creating && !isId(id))) return { view: INVALID };
  const data = parsed.data;
  const rates = {
    input_per_million: data.inputPerMillion,
    output_per_million: data.outputPerMillion,
    cached_input_per_million: data.cachedInputPerMillion,
  };
  const body = creating ? { provider: data.provider, model: data.model, ...rates } : rates;
  const result = await saveRate(session, id, body);
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/**
 * Changes what an action costs, its name, its text or whether it charges (`credit_action_price.update`). The actions are
 * declared by the code of the app: there is nothing to create and nothing to delete. The next charge uses the new price.
 * `translations`: only the texts that changed in other languages (`null`: none did).
 */
export async function saveActionPriceAction(
  id: number,
  draft: unknown,
  translations: unknown,
): Promise<CreditsState> {
  const { session, context } = await requireContext();
  if (!can(context, P.priceUpdate)) return { view: FORBIDDEN };
  const parsed = actionPriceDraft.safeParse(draft);
  const texts = translationsChange.safeParse(translations);
  if (!parsed.success || !texts.success || !isId(id)) return { view: INVALID };
  const { name, description, credits, isActive } = parsed.data;
  const result = await saveActionPrice(session, id, {
    name,
    description: description === "" ? null : description,
    credits,
    is_active: isActive,
    ...(texts.data === null ? {} : { translations: texts.data }),
  });
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Deletes a rate (`ai_credit_rate.delete`); the default `*` / `*` is never deleted (the backend refuses). */
export async function deleteRateAction(id: number): Promise<CreditsState> {
  const { session, context } = await requireContext();
  if (!can(context, P.rateDelete)) return { view: FORBIDDEN };
  if (!isId(id)) return { view: INVALID };
  const result = await deleteRate(session, id);
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/**
 * Adjusts the wallet of a company or a person (`credits.adjust`): a signed amount and a reason. `key` is the
 * `Idempotency-Key` of this attempt (one per attempt, kept while the person retries the same one): the same key twice moves
 * the balance once. The answer carries the balance the backend reports.
 */
export async function adjustWalletAction(
  ownerType: string,
  ownerId: string,
  amount: string,
  reason: string,
  key: string,
): Promise<CreditsState> {
  const { session, context } = await requireContext();
  if (!can(context, P.walletAdjust)) return { view: FORBIDDEN };
  if ((ownerType !== "user" && ownerType !== "organization") || !/^[\w.-]{1,100}$/.test(ownerId))
    return { view: INVALID };
  const parsed = parseAdjust(amount, reason);
  if (!parsed.ok || !KEY.test(key)) return { view: INVALID };
  const result = await adjustWallet(session, ownerType, ownerId, {
    amount: parsed.amount,
    reason: parsed.reason,
    idempotencyKey: key,
  });
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/platform", "layout");
  return { ok: true, wallet: result.value };
}
