import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, paginationSchema, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type {
  ActionPriceView,
  ClientsUseView,
  LedgerPage,
  LedgerRow,
  PackView,
  WalletView,
} from "../rules";

/**
 * What the customer's credit screens read (`GET /me/credits`, `/me/credits/history`, `/me/credits/packs`,
 * `/me/credits/prices`). The owner of the wallet is the person, or the company in a multi-company app; the backend picks
 * it from the session.
 */

const balanceWire = z.object({
  owner: z.object({
    type: z.enum(["user", "organization"]),
    id: z.union([z.string(), z.number()]),
  }),
  balance: z.number().int().nullable(),
  reserved: z.number().int().nullable(),
  available: z.number().int().nullable(),
  total: z.number().int().nullable(),
  low: z.boolean().optional(),
  expiring_soon: z.array(z.object({ credits: z.number().int(), expires_at: z.string() })),
  /** The space of a client whose agency pays: who pays, and the numbers above are `null`. */
  paid_by_agency: z
    .object({ name: z.string(), has_credits: z.boolean(), used_this_month: z.number().int() })
    .nullish(),
});
type BalanceWire = z.infer<typeof balanceWire>;

export const toWallet = (wire: BalanceWire): WalletView => ({
  ownerType: wire.owner.type,
  ownerId: String(wire.owner.id),
  balance: wire.balance ?? 0,
  reserved: wire.reserved ?? 0,
  available: wire.available ?? 0,
  total: wire.total ?? 0,
  low: wire.low ?? false,
  paidByAgency:
    wire.paid_by_agency == null
      ? null
      : {
          name: wire.paid_by_agency.name,
          hasCredits: wire.paid_by_agency.has_credits,
          usedThisMonth: wire.paid_by_agency.used_this_month,
        },
  expiringSoon: wire.expiring_soon.map((item) => ({
    credits: item.credits,
    expiresAt: item.expires_at,
  })),
});

const rowWire = z.object({
  id: z.number().int(),
  type: z.string(),
  amount: z.number().int(),
  balance_after: z.number().int().nullable(),
  available_after: z.number().int().nullable(),
  reason: z.string().nullish(),
  reference: z.string().nullish(),
  action: z.string().nullish(),
  used_by: z.object({ id: z.string(), name: z.string() }).nullish(),
  created_date: z.string(),
  /** Backend 2.1x: the payment of a purchase; null for any other movement. */
  payment: z
    .object({
      id: z.number().int(),
      reference: z.string().nullish(),
      amount: z.number().int(),
      amount_display: z.string().nullish(),
      currency: z.string(),
      status: z.string(),
      receipt_id: z.union([z.string(), z.number()]).nullish(),
      method: z
        .object({ type: z.string(), brand: z.string().nullish(), last4: z.string().nullish() })
        .nullish(),
    })
    .nullish(),
});

export const toLedgerRow = (wire: z.infer<typeof rowWire>): LedgerRow => ({
  id: wire.id,
  type: wire.type,
  amount: wire.amount,
  balanceAfter: wire.balance_after,
  availableAfter: wire.available_after,
  reason: wire.reason ?? null,
  reference: wire.reference ?? null,
  action: wire.action ?? null,
  usedBy: wire.used_by?.name ?? null,
  createdAt: wire.created_date,
  payment:
    wire.payment == null
      ? null
      : {
          id: wire.payment.id,
          reference: wire.payment.reference ?? null,
          amount: wire.payment.amount,
          amountDisplay: wire.payment.amount_display ?? "",
          currency: wire.payment.currency,
          status: wire.payment.status,
          receiptId: wire.payment.receipt_id == null ? null : String(wire.payment.receipt_id),
          method:
            wire.payment.method == null
              ? null
              : {
                  type: wire.payment.method.type,
                  brand: wire.payment.method.brand ?? "",
                  last4: wire.payment.method.last4 ?? null,
                },
        },
});

/**
 * The ledger as the backend sends it: the rows and their page numbers inside `data` (the shape the guide shows), or the
 * usual list with `pagination` beside `data`. Both are read; the wallet screens do not care which one a version uses.
 */
const historyWire = z.object({
  status: z.unknown(),
  data: z.object({ rows: z.array(rowWire), pagination: paginationSchema.nullish() }),
  pagination: paginationSchema.nullish(),
});

export const packWire = z.object({
  id: z.number().int(),
  name: z.string(),
  credits: z.number().int(),
  price: z.number().int(),
  currency: z.string(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
});

export const toPack = (wire: z.infer<typeof packWire>): PackView => ({
  id: wire.id,
  name: wire.name,
  credits: wire.credits,
  price: wire.price,
  currency: wire.currency,
  isActive: wire.is_active,
  sortOrder: wire.sort_order,
});

export const priceWire = z.object({
  code: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  credits: z.number().int(),
});

export const toPrice = (wire: z.infer<typeof priceWire>): ActionPriceView => ({
  code: wire.code,
  name: wire.name,
  description: wire.description ?? null,
  credits: wire.credits,
});

/** `GET /me/credits`: balance, reserved, available and what expires soon. */
export async function getMyCredits(session: SessionData): Promise<Result<WalletView, ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits",
    accessToken: session.at,
    schema: envelope(balanceWire),
  });
  return result.ok ? ok(toWallet(result.value.data)) : result;
}

const clientsWire = z.object({
  shared: z.boolean(),
  total: z.number().int(),
  own: z.number().int(),
  clients: z.array(z.object({ id: z.string(), name: z.string(), used: z.number().int() })),
});

/** `GET /me/credits/clients` (`organization.billing`): how much of the credits of this agency each client used this month. */
export async function getClientsUse(
  session: SessionData,
): Promise<Result<ClientsUseView, ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits/clients",
    accessToken: session.at,
    schema: envelope(clientsWire),
  });
  return result.ok ? ok(result.value.data) : result;
}

/**
 * `GET /me/credits/history`: one page of the ledger, the newest first, optionally of one `type`. Without a type it leaves out
 * what was only kept apart while the AI worked and came back (`holds=false`): one line for each thing that was used.
 */
export async function getMyHistory(
  session: SessionData,
  query: { page: number; size: number; type?: string },
): Promise<Result<LedgerPage, ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits/history",
    accessToken: session.at,
    query: {
      page: query.page,
      size: query.size,
      // By id: a purchase and the spend right after it often share the same second, and only the id keeps their order
      sort: "id",
      order: "desc",
      ...(query.type === undefined ? { holds: "false" } : { type: query.type }),
    },
    headers: await languageHeader(),
    schema: historyWire,
  });
  if (!result.ok) return result;
  const page = result.value.data.pagination ?? result.value.pagination ?? null;
  return ok({
    rows: result.value.data.rows.map(toLedgerRow),
    total: page?.total ?? result.value.data.rows.length,
    page: page?.page ?? query.page,
    size: page?.size ?? query.size,
  });
}

/** `GET /me/credits/prices`: what each action of the app costs (an action that is off is free and does not come). */
export async function getMyPrices(
  session: SessionData,
): Promise<Result<ActionPriceView[], ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits/prices",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: envelope(z.array(priceWire)),
  });
  return result.ok ? ok(result.value.data.map(toPrice)) : result;
}

/** `GET /me/credits/packs`: the packs on sale, in the order the platform chose. */
export async function getMyPacks(session: SessionData): Promise<Result<PackView[], ApiError>> {
  const result = await tenshi().request({
    path: "/me/credits/packs",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: listEnvelope(packWire),
  });
  return result.ok
    ? ok(
        result.value.data
          .map(toPack)
          .filter((pack) => pack.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder || a.credits - b.credits),
      )
    : result;
}
