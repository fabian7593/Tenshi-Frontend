import type { createBillingExtrasMock } from "./billing-extras";
import { sentCurrency } from "./currency";
import type { createPaymentsMock } from "./payments";
import type { Call, Reply } from "./platform";
import { languageOf, mergeTranslations, textsIn, type Translations } from "./texts";
import type { MockUser } from "./users";

/**
 * The credits of the mock backend (module credits), answered as the real one does (`/me/credits*`, `/credit_pack/*`,
 * `/ai_credit_rate/*`, `/credits/wallets/*`). A wallet is the person's (single mode) or the company's (multi); its ledger
 * has the eight kinds of row. A pack is bought through the same payments mock as a plan (the credits arrive only when the
 * payment succeeds), and an adjust needs an `Idempotency-Key`: the same key answers the same result and moves the balance
 * once. `/__credits` puts a wallet in a state and makes a path answer a 402 or a 429. Test-only.
 */

type Payments = ReturnType<typeof createPaymentsMock>;
type Extras = ReturnType<typeof createBillingExtrasMock>;

const DAY = 86_400_000;
const envelope = (status: number, message: string, data: unknown, extra = {}) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY credits rule",
  ...extra,
});
const ok = (data: unknown, extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, extra),
});
const refuse = (status: number, reason: string | null, field?: string): Reply => ({
  status,
  body: envelope(
    status,
    status === 404 ? "Not Found" : status === 403 ? "Forbidden" : "Bad Request",
    reason === null ? (field === undefined ? null : { field }) : { reason },
  ),
});

interface Row {
  id: number;
  type: string;
  amount: number;
  balance_after: number;
  reserved_after: number;
  available_after: number;
  reason: string | null;
  reference: string | null;
  action: string | null;
  created_date: string;
  /** Backend 2.1x: the payment of a purchase (its receipt is looked up when the row is read). */
  payment?: { id: number; reference: string; amount: number; currency: string } | null;
}

interface Wallet {
  balance: number;
  reserved: number;
  expiring: { credits: number; days: number }[];
  rows: Row[];
}

interface Pack {
  id: number;
  name: string;
  credits: number;
  price: number;
  currency: string;
  is_active: boolean;
  sort_order: number;
  /** The name in other languages (only the platform gets it); the one above is the original. */
  translations?: Translations;
}

interface Rate {
  id: number;
  provider: string;
  model: string;
  input_per_million: number;
  output_per_million: number;
  cached_input_per_million: number | null;
}

interface ActionPrice {
  id: number;
  code: string;
  name: string;
  description: string | null;
  credits: number;
  is_active: boolean;
  declared: boolean;
  translations: Translations;
  created_date: string;
  updated_date: string;
}

/** One action that charges, one that is free (0 credits) and one the code no longer declares. */
const SEED_PRICES = (): ActionPrice[] =>
  [
    {
      id: 1,
      code: "product_description",
      name: "Write a product description",
      description: "The AI writes the text of a product for your store",
      credits: 5,
      is_active: true,
      declared: true,
    },
    {
      id: 2,
      code: "share_link",
      name: "Share a link",
      description: null,
      credits: 0,
      is_active: true,
      declared: true,
    },
    {
      id: 3,
      code: "old_report",
      name: "Old report",
      description: null,
      credits: 3,
      is_active: false,
      declared: false,
    },
  ].map((price) => ({
    ...price,
    translations: {},
    created_date: "2026-11-01T00:00:00.000Z",
    updated_date: "2026-11-01T00:00:00.000Z",
  }));

const SEED_PACKS = (): Pack[] => [
  {
    id: 1,
    name: "Starter",
    credits: 500,
    price: 500,
    currency: "USD",
    is_active: true,
    sort_order: 1,
  },
  {
    id: 2,
    name: "Growth",
    credits: 2500,
    price: 2000,
    currency: "USD",
    is_active: true,
    sort_order: 2,
  },
  {
    id: 3,
    name: "Scale",
    credits: 10000,
    price: 6000,
    currency: "USD",
    is_active: true,
    sort_order: 3,
  },
  {
    id: 4,
    name: "Old pack",
    credits: 100,
    price: 100,
    currency: "USD",
    is_active: false,
    sort_order: 9,
  },
];
const SEED_RATES = (): Rate[] => [
  {
    id: 1,
    provider: "*",
    model: "*",
    input_per_million: 100,
    output_per_million: 300,
    cached_input_per_million: null,
  },
  {
    id: 2,
    provider: "anthropic",
    model: "claude-sonnet",
    input_per_million: 300,
    output_per_million: 1500,
    cached_input_per_million: 30,
  },
];

/** A refusal that a path answers while the control says so: a 402 or a quota 429 with its headers. */
interface Refusal {
  path: string;
  /** Only this method is refused (any when null): a page can be read while its save is refused. */
  method: string | null;
  status: number;
  data: Record<string, unknown> | null;
  message: string | null;
  retryAfter: number | null;
}

export interface CreditsWho {
  user: MockUser;
  organizationId: string | null;
}

export function createCreditsMock(
  pay: Payments,
  extras: Extras,
  languages: () => string[] = () => ["en"],
) {
  let on = true;
  let wallets = new Map<string, Wallet>();
  let packs = SEED_PACKS();
  let rates = SEED_RATES();
  let prices = SEED_PRICES();
  let nextPack = 10;
  let nextRate = 10;
  let nextRow = 1;
  let refusal: Refusal | null = null;
  const purchases = new Map<string, Reply>();
  const adjusts = new Map<string, Reply>();
  let adjustsApplied = 0;

  const ownerOf = (who: CreditsWho): string =>
    who.user.tenancy === "multi"
      ? `organization:${who.organizationId ?? ""}`
      : `user:${who.user.email}`;
  const walletOf = (key: string): Wallet => {
    let wallet = wallets.get(key);
    if (wallet === undefined) {
      wallet = { balance: 0, reserved: 0, expiring: [], rows: [] };
      wallets.set(key, wallet);
    }
    return wallet;
  };
  /** The size of the wallet: what it holds, or its last pack when that was more (as the backend counts it). */
  const totalOf = (wallet: Wallet) =>
    Math.max(
      wallet.balance,
      50,
      ...wallet.rows.filter((row) => row.type === "purchase").map((row) => row.amount),
    );
  const balanceOf = (key: string, wallet: Wallet) => {
    const [type, ...rest] = key.split(":");
    return {
      owner: { type, id: rest.join(":") },
      balance: wallet.balance,
      reserved: wallet.reserved,
      available: wallet.balance - wallet.reserved,
      total: totalOf(wallet),
      // A wallet that never held a credit is not low (the backend counts a total of 0 for it)
      low:
        (wallet.balance > 0 || wallet.rows.some((row) => row.amount > 0)) &&
        wallet.balance - wallet.reserved <= totalOf(wallet) * 0.2,
      paid_by_agency: null,
      expiring_soon: wallet.expiring.map((item) => ({
        credits: item.credits,
        expires_at: new Date(Date.now() + item.days * DAY).toISOString(),
      })),
    };
  };
  const addRow = (
    wallet: Wallet,
    type: string,
    amount: number,
    reason: string | null,
    reference: string | null = null,
    at: number = Date.now(),
    action: string | null = null,
  ): Row => {
    wallet.balance += amount;
    const row: Row = {
      id: nextRow++,
      type,
      amount,
      balance_after: wallet.balance,
      reserved_after: wallet.reserved,
      available_after: wallet.balance - wallet.reserved,
      reason,
      reference,
      action,
      created_date: new Date(at).toISOString(),
    };
    wallet.rows.push(row);
    return row;
  };
  const pageOf = (wallet: Wallet, query: URLSearchParams) => {
    const type = query.get("type");
    const size = Math.min(Math.max(Number(query.get("size") ?? 10) || 10, 1), 100);
    const page = Math.max(Number(query.get("page") ?? 1) || 1, 1);
    const all = wallet.rows
      .filter((row) => type === null || type === "" || row.type === type)
      // Without the holds unless a type is asked for: a filter by type still finds them, as in the backend
      .filter(
        (row) =>
          query.get("holds") !== "false" ||
          (type !== null && type !== "") ||
          !["reserve", "release"].includes(row.type),
      )
      .sort((a, b) => b.id - a.id);
    return {
      rows: all.slice((page - 1) * size, page * size).map(({ payment, ...row }) => ({
        ...row,
        payment:
          payment == null
            ? null
            : {
                ...payment,
                amount_display: (payment.amount / 100).toFixed(2),
                status: "succeeded",
                method: { type: "card", brand: "visa", last4: "4242" },
                receipt_id:
                  (extras.receiptOfPayment(payment.id)?.json as { id?: number } | undefined)?.id ??
                  null,
              },
      })),
      pagination: {
        total: all.length,
        page,
        size,
        total_pages: Math.max(1, Math.ceil(all.length / size)),
      },
    };
  };
  const packWire = (pack: Pack) => ({
    id: pack.id,
    name: pack.name,
    credits: pack.credits,
    price: pack.price,
    currency: pack.currency,
    is_active: pack.is_active,
    sort_order: pack.sort_order,
    created_date: "2026-11-01T00:00:00.000Z",
    updated_date: "2026-11-01T00:00:00.000Z",
  });
  /** Only the platform gets the texts in other languages (backend 2.1r.2); a customer gets the one of its language. */
  const packAdminWire = (pack: Pack) => ({
    ...packWire(pack),
    translations: pack.translations ?? {},
  });

  /** `/credit_action_price/*`: the code declares the actions, so there is only reading and editing. */
  const priceRoute = (call: Call, holds: (permission: string) => boolean): Reply | null => {
    const { method, path, query, body } = call;
    if (method === "GET" && path === "/credit_action_price/get_all")
      return holds("credit_action_price.get_all") ? ok(prices) : refuse(403, "forbidden");
    if (method !== "PUT" || path !== "/credit_action_price/edit") return null;
    if (!holds("credit_action_price.update")) return refuse(403, "forbidden");
    const found = prices.find((item) => item.id === Number(query.get("id")));
    if (found === undefined) return refuse(404, "not_found");
    if (
      body.credits !== undefined &&
      !(Number.isInteger(body.credits) && Number(body.credits) >= 0)
    )
      return refuse(400, null, "credits");
    if (body.name !== undefined && (typeof body.name !== "string" || body.name.trim() === ""))
      return refuse(400, null, "name");
    const texts = mergeTranslations(
      found.translations,
      body.translations,
      ["name", "description"],
      languages(),
    );
    if ("refused" in texts) return texts.refused;
    found.translations = texts.translations;
    if (typeof body.credits === "number") found.credits = body.credits;
    if (typeof body.name === "string") found.name = body.name.trim();
    if (typeof body.description === "string" || body.description === null)
      found.description = body.description;
    if (typeof body.is_active === "boolean") found.is_active = body.is_active;
    found.updated_date = new Date().toISOString();
    return ok(found);
  };

  /** `/credit_pack/*` and `/ai_credit_rate/*` of the platform. */
  const adminRoute = (call: Call, holds: (permission: string) => boolean): Reply | null => {
    const { method, path, query, body } = call;
    const pack = /^\/credit_pack\/(get_all|get|add|edit|delete)$/.exec(path);
    const rate = /^\/ai_credit_rate\/(get_all|options|get|add|edit|delete)$/.exec(path);
    const id = Number(query.get("id"));
    if (pack !== null) {
      const action = pack[1];
      const need: Record<string, string> = {
        get_all: "credit_pack.get_all",
        get: "credit_pack.get_by_id",
        add: "credit_pack.create",
        edit: "credit_pack.update",
        delete: "credit_pack.delete",
      };
      if (!holds(need[action ?? ""] ?? "")) return refuse(403, "forbidden");
      if (action === "get_all" && method === "GET") return ok(packs.map(packAdminWire));
      const found = packs.find((item) => item.id === id);
      if (action === "get")
        return found === undefined ? refuse(404, "not_found") : ok(packAdminWire(found));
      if (action === "add" && method === "POST") {
        if (typeof body.name !== "string" || body.name.trim() === "")
          return refuse(400, null, "name");
        if (!Number.isInteger(body.credits) || Number(body.credits) <= 0)
          return refuse(400, null, "credits");
        if (!Number.isInteger(body.price) || Number(body.price) <= 0)
          return refuse(400, null, "price");
        const currency = sentCurrency(body.currency);
        if (currency === null) return refuse(400, null, "currency");
        const texts = mergeTranslations({}, body.translations, ["name"], languages());
        if ("refused" in texts) return texts.refused;
        const created: Pack = {
          translations: texts.translations,
          id: nextPack++,
          name: body.name.trim(),
          credits: Number(body.credits),
          price: Number(body.price),
          currency,
          is_active: body.is_active !== false,
          sort_order: Number.isInteger(body.sort_order) ? Number(body.sort_order) : 0,
        };
        packs.push(created);
        return ok(packAdminWire(created));
      }
      if (found === undefined) return refuse(404, "not_found");
      if (action === "edit" && method === "PUT") {
        if (["credits", "price", "currency"].some((key) => body[key] !== undefined))
          return refuse(409, "in_use");
        const texts = mergeTranslations(
          found.translations ?? {},
          body.translations,
          ["name"],
          languages(),
        );
        if ("refused" in texts) return texts.refused;
        found.translations = texts.translations;
        if (typeof body.name === "string" && body.name.trim() !== "") found.name = body.name.trim();
        if (typeof body.is_active === "boolean") found.is_active = body.is_active;
        if (Number.isInteger(body.sort_order)) found.sort_order = Number(body.sort_order);
        return ok(packAdminWire(found));
      }
      if (action === "delete" && method === "DELETE") {
        packs = packs.filter((item) => item.id !== id);
        return ok(null);
      }
      return null;
    }
    if (rate !== null) {
      const action = rate[1];
      const need: Record<string, string> = {
        get_all: "ai_credit_rate.get_all",
        options: "ai_credit_rate.get_all",
        get: "ai_credit_rate.get_by_id",
        add: "ai_credit_rate.create",
        edit: "ai_credit_rate.update",
        delete: "ai_credit_rate.delete",
      };
      if (!holds(need[action ?? ""] ?? "")) return refuse(403, "forbidden");
      if (action === "get_all" && method === "GET") return ok(rates);
      // The providers and models the editor offers: the fake one in use, and the ones Tenshi knows
      if (action === "options" && method === "GET") {
        return ok({
          providers: [
            {
              provider: "fake",
              configured: true,
              models: [{ model: "fake-chat", configured: true }],
            },
            { provider: "anthropic", configured: false, models: [] },
            { provider: "openai", configured: false, models: [] },
          ],
        });
      }
      const found = rates.find((item) => item.id === id);
      if (action === "get") return found === undefined ? refuse(404, "not_found") : ok(found);
      const whole = (value: unknown) => Number.isInteger(value) && Number(value) >= 0;
      if (action === "add" && method === "POST") {
        if (typeof body.provider !== "string" || body.provider.trim() === "")
          return refuse(400, null, "provider");
        if (typeof body.model !== "string" || body.model.trim() === "")
          return refuse(400, null, "model");
        if (!whole(body.input_per_million)) return refuse(400, null, "input_per_million");
        if (!whole(body.output_per_million)) return refuse(400, null, "output_per_million");
        if (rates.some((item) => item.provider === body.provider && item.model === body.model))
          return refuse(409, "already_exists");
        const created: Rate = {
          id: nextRate++,
          provider: body.provider.trim(),
          model: body.model.trim(),
          input_per_million: Number(body.input_per_million),
          output_per_million: Number(body.output_per_million),
          cached_input_per_million: whole(body.cached_input_per_million)
            ? Number(body.cached_input_per_million)
            : null,
        };
        rates.push(created);
        return ok(created);
      }
      if (found === undefined) return refuse(404, "not_found");
      if (action === "edit" && method === "PUT") {
        if (body.provider !== undefined || body.model !== undefined)
          return refuse(400, null, "provider");
        if (whole(body.input_per_million)) found.input_per_million = Number(body.input_per_million);
        if (whole(body.output_per_million))
          found.output_per_million = Number(body.output_per_million);
        if ("cached_input_per_million" in body)
          found.cached_input_per_million = whole(body.cached_input_per_million)
            ? Number(body.cached_input_per_million)
            : null;
        return ok(found);
      }
      if (action === "delete" && method === "DELETE") {
        if (found.provider === "*" && found.model === "*") return refuse(409, "in_use");
        rates = rates.filter((item) => item.id !== id);
        return ok(null);
      }
      return null;
    }
    const wallet = /^\/credits\/wallets\/([^/]+)\/([^/]+)(\/adjust)?$/.exec(path);
    if (wallet === null) return null;
    const [, type, ownerId, adjust] = wallet;
    if (type !== "user" && type !== "organization") return refuse(400, null, "ownerType");
    const key = `${type}:${decodeURIComponent(ownerId ?? "")}`;
    if (adjust === undefined && method === "GET") {
      if (!holds("credits.read")) return refuse(403, "forbidden");
      const target = walletOf(key);
      return ok({ ...balanceOf(key, target), history: pageOf(target, query) });
    }
    if (adjust !== undefined && method === "POST") {
      if (!holds("credits.adjust")) return refuse(403, "forbidden");
      if (call.idempotencyKey === undefined || call.idempotencyKey === "")
        return refuse(400, "idempotency_key_required");
      const replay = adjusts.get(`${key}:${call.idempotencyKey}`);
      if (replay !== undefined) return replay;
      const amount = body.amount;
      if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount === 0)
        return refuse(400, null, "amount");
      if (typeof body.reason !== "string" || body.reason.trim() === "" || body.reason.length > 250)
        return refuse(400, null, "reason");
      const target = walletOf(key);
      // The balance never goes under what is reserved
      if (target.balance + amount < target.reserved) return refuse(409, "insufficient_credits");
      const entry = addRow(target, "adjust", amount, body.reason.trim());
      adjustsApplied += 1;
      const reply = ok({ entry, credits: balanceOf(key, target) });
      adjusts.set(`${key}:${call.idempotencyKey}`, reply);
      return reply;
    }
    return null;
  };

  /** `/me/credits*`: the wallet of the person (single) or of the company (multi). */
  const meRoute = (call: Call, who: CreditsWho): Reply | null => {
    const { method, path, query, body } = call;
    const key = ownerOf(who);
    // Who pays, as the payments and the coupons name them
    const payer = who.organizationId ?? who.user.email;
    if (method === "GET" && path === "/me/credits") return ok(balanceOf(key, walletOf(key)));
    if (method === "GET" && path === "/me/credits/history") return ok(pageOf(walletOf(key), query));
    if (method === "GET" && path === "/me/credits/packs")
      return ok(
        packs
          .filter((item) => item.is_active)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((item) => {
            const { name } = textsIn(
              { name: item.name, translations: item.translations ?? {} },
              languageOf(call, languages()),
            );
            return packWire({ ...item, name });
          }),
      );
    // Only the actions that are on: one that was turned off is free and is not listed
    if (method === "GET" && path === "/me/credits/prices")
      return ok(
        prices
          .filter((item) => item.is_active && item.credits > 0)
          .map((item) => {
            const { code, name, description, credits } = textsIn(
              item,
              languageOf(call, languages()),
            );
            return { code, name, description, credits };
          }),
      );
    const quoted = /^\/me\/credits\/packs\/(\d+)\/quote$/.exec(path);
    if (method === "GET" && quoted !== null) {
      const pack = packs.find((item) => item.id === Number(quoted[1]) && item.is_active);
      if (pack === undefined) return refuse(404, "not_found");
      const { off, code } = extras.discountFor(payer, pack.price, null, true);
      return ok({
        pack_id: pack.id,
        credits: pack.credits,
        currency: pack.currency,
        price: pack.price,
        price_display: (pack.price / 100).toFixed(2),
        discount: off,
        discount_display: (off / 100).toFixed(2),
        coupon_code: code,
        total: pack.price - off,
        total_display: ((pack.price - off) / 100).toFixed(2),
      });
    }
    const buy = /^\/me\/credits\/packs\/(\d+)\/purchase$/.exec(path);
    if (method === "POST" && buy !== null) {
      const pack = packs.find((item) => item.id === Number(buy[1]) && item.is_active);
      if (pack === undefined) return refuse(404, "not_found");
      if (call.idempotencyKey === undefined || call.idempotencyKey === "")
        return refuse(400, "idempotency_key_required");
      const replay = purchases.get(`${key}:${call.idempotencyKey}`);
      if (replay !== undefined) return replay;
      const { off, code } = extras.discountFor(payer, pack.price, null, true);
      const reply = pay.start({
        owner: payer,
        amount: pack.price - off,
        discount: off,
        coupon: code,
        currency: pack.currency,
        purpose: "credit_pack",
        description: `${pack.name} pack`,
        provider: body.provider,
        flow: body.flow,
        token: body.payment_method_token,
        key: call.idempotencyKey,
        apply: (paid) => {
          const wallet = walletOf(key);
          const row = addRow(
            wallet,
            "purchase",
            pack.credits,
            `${pack.name} pack`,
            `PACK-${String(pack.id)}`,
          );
          row.payment = paid ?? null;
          return null;
        },
      });
      // Only a payment that was created is remembered: a refused attempt may be tried again with the same key
      if (reply.status === 200) purchases.set(`${key}:${call.idempotencyKey}`, reply);
      const data = (reply.body as { data?: Record<string, unknown> }).data;
      if (reply.status === 200 && data !== undefined) data.credits = balanceOf(key, walletOf(key));
      return reply;
    }
    return null;
  };

  const refusalReply = (path: string, method: string): Reply | null => {
    if (refusal === null || !path.startsWith(refusal.path)) return null;
    if (refusal.method !== null && refusal.method !== method) return null;
    return {
      status: refusal.status,
      body: envelope(
        refusal.status,
        refusal.status === 429 ? "Too Many Requests" : "Payment Required",
        refusal.data,
        {},
      ),
      ...(refusal.retryAfter === null
        ? {}
        : { headers: { "retry-after": String(refusal.retryAfter) } }),
    };
  };

  return {
    isOn: () => on,
    reset: () => {
      on = true;
      wallets = new Map();
      packs = SEED_PACKS();
      rates = SEED_RATES();
      prices = SEED_PRICES();
      nextPack = 10;
      nextRate = 10;
      nextRow = 1;
      refusal = null;
      purchases.clear();
      adjusts.clear();
      adjustsApplied = 0;
    },
    /**
     * `/__credits`: `on` turns the module off; `owner` (`user:<email>` or `organization:<id>`) with `balance`, `reserved`,
     * `expiring` and `history` (a number of movements of every kind) puts a wallet in a state; `refuse` makes the calls of a
     * path answer a 402 or a quota 429 (`null` stops it); `spend` (the code of an action) holds and charges its price, as
     * `spendCredits` does; `packs` and `rates` come back as they are.
     */
    control: (body: Record<string, unknown>) => {
      if (typeof body.on === "boolean") on = body.on;
      if (typeof body.owner === "string") {
        const wallet = walletOf(body.owner);
        if (typeof body.reset === "boolean" && body.reset)
          Object.assign(wallet, { balance: 0, reserved: 0, expiring: [], rows: [] });
        const history = typeof body.history === "number" ? Math.min(200, body.history) : 0;
        const kinds = [
          "grant",
          "purchase",
          "reserve",
          "release",
          "consume",
          "expire",
          "refund",
          "adjust",
        ];
        for (let index = 0; index < history; index += 1) {
          const kind = kinds[index % kinds.length] ?? "grant";
          const amount = ["consume", "expire", "reserve"].includes(kind) ? -10 : 25;
          addRow(
            wallet,
            kind,
            amount,
            `Seed ${String(index + 1)}`,
            null,
            Date.now() - (history - index) * 3_600_000,
          );
        }
        if (typeof body.reserved === "number") wallet.reserved = body.reserved;
        if (Array.isArray(body.expiring))
          wallet.expiring = (body.expiring as { credits: number; days: number }[]).map((item) => ({
            credits: item.credits,
            days: item.days,
          }));
        // A pack bought before, so the notice "under 10 % of the last pack" has something to compare to
        if (typeof body.lastPack === "number")
          addRow(wallet, "purchase", body.lastPack, "Pack", "PACK-1");
        if (typeof body.balance === "number") wallet.balance = body.balance;
        if (typeof body.spend === "string") {
          const price = prices.find((item) => item.code === body.spend);
          const credits = price?.credits ?? 1;
          addRow(wallet, "consume", -credits, null, null, Date.now(), body.spend);
        }
      }
      if ("refuse" in body) {
        const spec = body.refuse as Partial<Refusal> | null;
        refusal =
          spec === null || typeof spec.path !== "string"
            ? null
            : {
                path: spec.path,
                method: typeof spec.method === "string" ? spec.method.toUpperCase() : null,
                status: spec.status === 429 ? 429 : 402,
                data: spec.data ?? null,
                message: spec.message ?? null,
                retryAfter: typeof spec.retryAfter === "number" ? spec.retryAfter : null,
              };
      }
      return {
        credits: { on, adjustsApplied, packs: packs.length, rates: rates.length },
        wallets: Object.fromEntries(
          [...wallets].map(([key, wallet]) => [
            key,
            { balance: wallet.balance, rows: wallet.rows.length },
          ]),
        ),
      };
    },
    /** A path that the control made answer a 402 or a 429, for any call (before the other routes). */
    refusal: refusalReply,
    route: (call: Call, who: CreditsWho, holds: (permission: string) => boolean): Reply | null => {
      const mine = call.path.startsWith("/me/credits");
      const admin = /^\/(credit_pack|ai_credit_rate|credit_action_price|credits)\//.test(call.path);
      if (!mine && !admin) return null;
      if (!on) return refuse(404, null);
      return mine ? meRoute(call, who) : (priceRoute(call, holds) ?? adminRoute(call, holds));
    },
  };
}
