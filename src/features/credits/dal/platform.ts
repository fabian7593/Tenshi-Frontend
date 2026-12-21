import "server-only";
import { z } from "zod";
import { translationsWire, type TranslationsPatch } from "@/lib/i18n/translations";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, HttpMethod, Output, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { ActionPriceAdminView, PackAdminView, RateView, WalletView } from "../rules";
import type { RateOption } from "../rate-rules";
import { packWire, priceWire, toPack, toPrice, toWallet } from "./wallet";

/**
 * The calls of the platform to the credits: the packs (`/credit_pack/*`), the rates (`/ai_credit_rate/*`), the prices of the
 * actions (`/credit_action_price/*`) and the wallet of an owner (`GET /credits/wallets/{type}/{id}`, `POST .../adjust`).
 * Every change is audited by the backend.
 */

function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    query?: Record<string, string | number>;
    idempotencyKey?: string;
  } = {},
): Promise<Result<Output<S>, ApiError>> {
  return tenshi().request({ method, path, accessToken: session.at, schema, ...options });
}

const rateWire = z.object({
  id: z.number().int(),
  provider: z.string(),
  model: z.string(),
  input_per_million: z.number().int(),
  output_per_million: z.number().int(),
  cached_input_per_million: z.number().int().nullish(),
});

export const toRate = (wire: z.infer<typeof rateWire>): RateView => ({
  id: wire.id,
  provider: wire.provider,
  model: wire.model,
  inputPerMillion: wire.input_per_million,
  outputPerMillion: wire.output_per_million,
  cachedInputPerMillion: wire.cached_input_per_million ?? null,
});

const adminPackWire = packWire.extend({ translations: translationsWire });

export const toAdminPack = (wire: z.infer<typeof adminPackWire>): PackAdminView => ({
  ...toPack(wire),
  translations: wire.translations,
});

/** `GET /credit_pack/get_all`: every pack, the inactive ones too. */
export async function listPacks(session: SessionData): Promise<Result<PackAdminView[], ApiError>> {
  const result = await call(session, "GET", "/credit_pack/get_all", listEnvelope(adminPackWire), {
    query: { size: 100, sort: "sort_order", order: "asc" },
  });
  return result.ok ? ok(result.value.data.map(toAdminPack)) : result;
}

/** `POST /credit_pack/add` (no id: name, credits, price, currency) or `PUT /credit_pack/edit?id=` (name, active, order). */
export async function savePack(
  session: SessionData,
  id: number | null,
  body: Record<string, unknown>,
): Promise<Result<PackAdminView, ApiError>> {
  const result =
    id === null
      ? await call(session, "POST", "/credit_pack/add", envelope(adminPackWire), { body })
      : await call(session, "PUT", "/credit_pack/edit", envelope(adminPackWire), {
          query: { id },
          body,
        });
  return result.ok ? ok(toAdminPack(result.value.data)) : result;
}

/** `DELETE /credit_pack/delete?id=`. */
export async function deletePack(
  session: SessionData,
  id: number,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", "/credit_pack/delete", envelope(z.unknown()), {
    query: { id },
  });
  return result.ok ? ok(true) : result;
}

/** `GET /ai_credit_rate/get_all`. */
export async function listRates(session: SessionData): Promise<Result<RateView[], ApiError>> {
  const result = await call(session, "GET", "/ai_credit_rate/get_all", listEnvelope(rateWire), {
    query: { size: 100 },
  });
  return result.ok ? ok(result.value.data.map(toRate)) : result;
}

const rateOptionsWire = z.object({
  providers: z.array(
    z.object({
      provider: z.string(),
      configured: z.boolean(),
      models: z.array(z.object({ model: z.string(), configured: z.boolean() })),
    }),
  ),
});

/** `GET /ai_credit_rate/options`: the providers and models the editor of the rates offers (nobody types a code). */
export async function listRateOptions(
  session: SessionData,
): Promise<Result<RateOption[], ApiError>> {
  const result = await call(session, "GET", "/ai_credit_rate/options", envelope(rateOptionsWire));
  return result.ok ? ok(result.value.data.providers) : result;
}

/** `POST /ai_credit_rate/add` (provider, model and the rates) or `PUT /ai_credit_rate/edit?id=` (the rates only). */
export async function saveRate(
  session: SessionData,
  id: number | null,
  body: Record<string, unknown>,
): Promise<Result<RateView, ApiError>> {
  const result =
    id === null
      ? await call(session, "POST", "/ai_credit_rate/add", envelope(rateWire), { body })
      : await call(session, "PUT", "/ai_credit_rate/edit", envelope(rateWire), {
          query: { id },
          body,
        });
  return result.ok ? ok(toRate(result.value.data)) : result;
}

/** `DELETE /ai_credit_rate/delete?id=`: never the default rate (`*` / `*`). */
export async function deleteRate(
  session: SessionData,
  id: number,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", "/ai_credit_rate/delete", envelope(z.unknown()), {
    query: { id },
  });
  return result.ok ? ok(true) : result;
}

const adminPriceWire = priceWire.extend({
  id: z.number().int(),
  is_active: z.boolean(),
  declared: z.boolean(),
  translations: translationsWire,
});

export const toAdminPrice = (wire: z.infer<typeof adminPriceWire>): ActionPriceAdminView => ({
  ...toPrice(wire),
  id: wire.id,
  isActive: wire.is_active,
  declared: wire.declared,
  translations: wire.translations,
});

/** `GET /credit_action_price/get_all`: every action that can charge credits, the free ones too. */
export async function listActionPrices(
  session: SessionData,
): Promise<Result<ActionPriceAdminView[], ApiError>> {
  const path = "/credit_action_price/get_all";
  const result = await call(session, "GET", path, envelope(z.array(adminPriceWire)));
  return result.ok ? ok(result.value.data.map(toAdminPrice)) : result;
}

/**
 * `PUT /credit_action_price/edit?id=`: the price, the name, the text, whether it charges and the texts that changed in other
 * languages. The code never changes.
 */
export async function saveActionPrice(
  session: SessionData,
  id: number,
  body: {
    name: string;
    description: string | null;
    credits: number;
    is_active: boolean;
    translations?: TranslationsPatch;
  },
): Promise<Result<ActionPriceAdminView, ApiError>> {
  const path = "/credit_action_price/edit";
  const result = await call(session, "PUT", path, envelope(adminPriceWire), {
    query: { id },
    body,
  });
  return result.ok ? ok(toAdminPrice(result.value.data)) : result;
}

export type WalletOwnerType = "user" | "organization";

/** The wallet of an owner in the console; `paidBy`: the agency whose credits this client space uses. */
export interface AdminWalletView extends WalletView {
  paidBy: { id: string; name: string } | null;
}

const walletWire = z.object({
  owner: z.object({
    type: z.enum(["user", "organization"]),
    id: z.union([z.string(), z.number()]),
  }),
  balance: z.number().int(),
  reserved: z.number().int(),
  available: z.number().int(),
  total: z.number().int(),
  expiring_soon: z.array(z.object({ credits: z.number().int(), expires_at: z.string() })),
  paid_by: z.object({ id: z.string(), name: z.string() }).nullish(),
});

/** `GET /credits/wallets/{type}/{id}` (`credits.read`): the wallet of any owner. */
export async function getWallet(
  session: SessionData,
  ownerType: WalletOwnerType,
  ownerId: string,
): Promise<Result<AdminWalletView, ApiError>> {
  const result = await call(
    session,
    "GET",
    `/credits/wallets/${ownerType}/${encodeURIComponent(ownerId)}`,
    envelope(walletWire),
  );
  return result.ok
    ? ok({ ...toWallet(result.value.data), paidBy: result.value.data.paid_by ?? null })
    : result;
}

const adjustWire = z.object({ credits: walletWire });

/**
 * `POST /credits/wallets/{type}/{id}/adjust` (`credits.adjust`): a signed amount and a reason. The `Idempotency-Key`
 * is mandatory: the same key answers the same result and moves the balance once. The answer carries the new balance.
 */
export async function adjustWallet(
  session: SessionData,
  ownerType: WalletOwnerType,
  ownerId: string,
  input: { amount: number; reason: string; idempotencyKey: string },
): Promise<Result<WalletView, ApiError>> {
  const result = await call(
    session,
    "POST",
    `/credits/wallets/${ownerType}/${encodeURIComponent(ownerId)}/adjust`,
    envelope(adjustWire),
    {
      body: { amount: input.amount, reason: input.reason },
      idempotencyKey: input.idempotencyKey,
    },
  );
  return result.ok ? ok(toWallet(result.value.data.credits)) : result;
}
