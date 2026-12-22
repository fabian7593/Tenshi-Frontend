import { sentCurrency } from "./currency";
import type { Call, Reply } from "./platform";

/**
 * The coupons, the receipts and the billing details of the mock backend (module payments), answered as the real one does
 * (`/me/coupons*`, `/me/receipts*`, `/me/billing_details`). A coupon that cannot be used says why with `data.reason`
 * (`not_found` 404; `not_redeemable`, `limit_reached` and `not_applicable` 409). A receipt is issued when a payment of
 * money succeeds and never changes; its PDF is a tiny valid file. Test-only.
 */

const envelope = (status: number, message: string, data: unknown, extra = {}) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY coupon rule",
  ...extra,
});
const ok = (data: unknown, extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, extra),
});
const refuse = (status: number, reason: string | null): Reply => ({
  status,
  body: envelope(
    status,
    status === 404 ? "Not Found" : "Conflict",
    reason === null ? null : { reason },
  ),
});

interface CouponDef {
  id: number;
  code: string;
  name: string;
  type: "percent" | "amount";
  percentOff: number | null;
  amountOff: number | null;
  duration: "once" | "repeating" | "forever";
  charges: number | null;
  problem: "not_redeemable" | "limit_reached" | "not_applicable" | null;
}

/** A coupon with what the platform keeps about it (`/coupon/*`); the ones the screens of the customer use are a subset. */
interface AdminCoupon extends CouponDef {
  currency: string | null;
  archived: boolean;
  expiresAt: string | null;
  maxRedemptions: number | null;
  maxPerOwner: number;
  redeemed: number;
  plans: string[];
  prices: number[];
  createdAt: string;
}

const SEED: readonly CouponDef[] = [
  {
    id: 1,
    code: "SUMMER20",
    name: "Summer 20",
    type: "percent",
    percentOff: 20,
    amountOff: null,
    duration: "once",
    charges: 1,
    problem: null,
  },
  {
    id: 2,
    code: "FIVEOFF",
    name: "Five off",
    type: "amount",
    percentOff: null,
    amountOff: 500,
    duration: "once",
    charges: 1,
    problem: null,
  },
  {
    id: 3,
    code: "FOREVER10",
    name: "Forever 10",
    type: "percent",
    percentOff: 10,
    amountOff: null,
    duration: "forever",
    charges: null,
    problem: null,
  },
  {
    id: 4,
    code: "OLD2020",
    name: "Old",
    type: "percent",
    percentOff: 50,
    amountOff: null,
    duration: "once",
    charges: 1,
    problem: "not_redeemable",
  },
  {
    id: 5,
    code: "FULL",
    name: "Full",
    type: "percent",
    percentOff: 50,
    amountOff: null,
    duration: "once",
    charges: 1,
    problem: "limit_reached",
  },
  {
    id: 6,
    code: "OTHERPLAN",
    name: "Other plan",
    type: "percent",
    percentOff: 50,
    amountOff: null,
    duration: "once",
    charges: 1,
    problem: "not_applicable",
  },
];

const seedCoupons = (): AdminCoupon[] =>
  SEED.map((coupon, index) => ({
    ...coupon,
    currency: coupon.type === "amount" ? "USD" : null,
    archived: false,
    expiresAt: coupon.problem === "not_redeemable" ? "2020-12-31T23:59:59.000Z" : null,
    maxRedemptions: coupon.problem === "limit_reached" ? 5 : null,
    maxPerOwner: 1,
    redeemed: coupon.problem === "limit_reached" ? 5 : 0,
    plans: [],
    prices: [],
    createdAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
  }));

export interface Receipt {
  id: number;
  owner: string;
  paymentId: number;
  reference: string;
  provider: string;
  currency: string;
  amount: number;
  discount: number;
  credit: number;
  issuedAt: number;
  description: string;
  /** The seats of the line of a price per person; the amount is already the total. */
  seats?: number | null;
  refunded: number;
}

const FIELDS = [
  "legal_name",
  "tax_id",
  "address_line1",
  "address_line2",
  "city",
  "state",
  "postal_code",
  "country",
  "email",
] as const;

/** A PDF as small as a PDF can be: it opens, it is not empty and it starts with the magic bytes. */
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "latin1",
);

export function createBillingExtrasMock() {
  let receipts: Receipt[] = [];
  let redemptions: { id: number; owner: string; code: string; left: number | null }[] = [];
  let details = new Map<string, Record<string, string | null>>();
  let nextReceipt = 1;
  let nextRedemption = 1;
  let coupons = seedCoupons();
  let nextCoupon = coupons.length + 1;
  const redeemKeys = new Map<string, Reply>();
  const state = { couponsOn: true };

  /** Why a coupon cannot be redeemed now: the seeds say it themselves, the ones the platform made are worked out. */
  const problemNow = (coupon: AdminCoupon): CouponDef["problem"] => {
    if (coupon.problem !== null) return coupon.problem;
    if (coupon.archived) return "not_redeemable";
    if (coupon.expiresAt !== null && new Date(coupon.expiresAt) <= new Date())
      return "not_redeemable";
    if (coupon.maxRedemptions !== null && coupon.redeemed >= coupon.maxRedemptions)
      return "limit_reached";
    return null;
  };

  const find = (code: unknown): AdminCoupon | undefined =>
    coupons.find(
      (coupon) =>
        coupon.code ===
        String(code ?? "")
          .trim()
          .toUpperCase(),
    );

  const discountWire = (coupon: CouponDef) => ({
    type: coupon.type,
    percent_off: coupon.percentOff,
    amount_off: coupon.amountOff,
    duration: coupon.duration,
    charges: coupon.charges,
  });

  /** What a coupon takes off an amount: a percent of it, or a fixed amount, never more than the amount. */
  const takeOff = (coupon: CouponDef, amount: number): number =>
    Math.min(
      amount,
      coupon.type === "percent"
        ? Math.round((amount * (coupon.percentOff ?? 0)) / 100)
        : (coupon.amountOff ?? 0),
    );

  const problemOf = (code: unknown, owner: string): Reply | AdminCoupon => {
    const coupon = find(code);
    if (coupon === undefined) return refuse(404, "not_found");
    const problem = problemNow(coupon);
    if (problem !== null) return refuse(409, problem);
    const used = redemptions.filter((item) => item.owner === owner && item.code === coupon.code);
    return used.length >= coupon.maxPerOwner ? refuse(409, "limit_reached") : coupon;
  };

  const quote = (
    owner: string,
    code: unknown,
    price: { amount: number; currency: string } | undefined,
  ): Reply => {
    if (!state.couponsOn) return refuse(404, null);
    const coupon = problemOf(code, owner);
    if ("status" in coupon) return coupon;
    if (price === undefined) return refuse(404, "not_found");
    const off = takeOff(coupon, price.amount);
    return ok({
      code: coupon.code,
      currency: price.currency,
      price: price.amount,
      discount_amount: off,
      total: price.amount - off,
      discount: discountWire(coupon),
    });
  };

  /**
   * What a charge of an owner loses to a coupon, as the backend works it out: ONE coupon per charge, the ones the owner
   * redeemed before go first, and only then the one sent with the payment. A pack of credits takes no coupon limited to
   * plans or prices, nor one that would leave nothing to pay.
   */
  const discountFor = (
    owner: string,
    amount: number,
    code: unknown,
    pack = false,
  ): { off: number; code: string | null } => {
    const fits = (coupon: AdminCoupon) =>
      !pack ||
      (coupon.plans.length === 0 && coupon.prices.length === 0 && takeOff(coupon, amount) < amount);
    const redeemed = redemptions
      .filter((item) => item.owner === owner && (item.left === null || item.left > 0))
      .map((item) => coupons.find((candidate) => candidate.code === item.code));
    const typed = typeof code === "string" && code !== "" ? find(code) : undefined;
    for (const coupon of [
      ...redeemed,
      typed !== undefined && problemNow(typed) === null ? typed : undefined,
    ])
      if (coupon !== undefined && takeOff(coupon, amount) > 0 && fits(coupon))
        return { off: takeOff(coupon, amount), code: coupon.code };
    return { off: 0, code: null };
  };

  /** The coupon sent with a payment, checked as the backend does: `null` when it is fine, the refusal otherwise. */
  const check = (owner: string, code: unknown): Reply | null => {
    if (code === undefined || code === null || code === "") return null;
    if (!state.couponsOn) return refuse(404, null);
    const found = problemOf(code, owner);
    return "status" in found ? found : null;
  };

  /** A coupon sent with a payment that went through is used up (the ones that last once). */
  const consume = (owner: string, code: unknown): void => {
    if (typeof code !== "string" || code === "") return;
    const coupon = find(code);
    if (coupon === undefined) return;
    const found = redemptions.find((item) => item.owner === owner && item.code === coupon.code);
    if (found !== undefined && found.left !== null) found.left -= 1;
    // A code typed at the checkout is redeemed there: it counts as one use of the coupon, and this charge is one of its
    else if (found === undefined) {
      coupon.redeemed += 1;
      const left = coupon.charges === null ? null : coupon.charges - 1;
      redemptions.push({ id: nextRedemption++, owner, code: coupon.code, left });
    }
  };

  const redemptionWire = (item: (typeof redemptions)[number]) => {
    const coupon = coupons.find((candidate) => candidate.code === item.code);
    return {
      id: item.id,
      code: item.code,
      name: coupon?.name ?? null,
      discount_type: coupon?.type ?? null,
      percent_off: coupon?.percentOff ?? null,
      amount_off: coupon?.amountOff ?? null,
      currency: coupon?.currency ?? null,
      duration: coupon?.duration ?? null,
      uses_left: item.left,
      status: item.left === null || item.left > 0 ? "active" : "used",
      limited_to_plans: coupon === undefined || coupon.plans.length === 0 ? null : coupon.plans,
    };
  };

  const detailsOf = (owner: string): Record<string, string | null> => {
    const found = details.get(owner);
    if (found !== undefined) return found;
    const empty = Object.fromEntries(FIELDS.map((field) => [field, null])) as Record<
      string,
      string | null
    >;
    details.set(owner, empty);
    return empty;
  };

  const party = (
    name: string | null,
    taxId: string | null,
    address: string[],
    email: string | null,
  ) => ({
    name,
    tax_id: taxId,
    address,
    email,
  });

  const summaryOf = (receipt: Receipt) => ({
    id: receipt.id,
    number: `R-2026-${String(receipt.id).padStart(6, "0")}`,
    payment_id: receipt.paymentId,
    currency: receipt.currency,
    total: receipt.amount,
    issued_at: new Date(receipt.issuedAt).toISOString(),
    refunded_total: receipt.refunded,
  });

  const fullOf = (receipt: Receipt) => {
    const buyer = detailsOf(receipt.owner);
    return {
      ...summaryOf(receipt),
      language: "en",
      seller: party(
        "Tenshi Demo",
        "3-101-000000",
        ["Main street 1", "San Jose, CR"],
        "billing@tenshi.test",
      ),
      buyer: party(
        buyer.legal_name ?? null,
        buyer.tax_id ?? null,
        [
          buyer.address_line1,
          buyer.address_line2,
          [buyer.city, buyer.state, buyer.postal_code].filter(Boolean).join(" "),
          buyer.country,
        ].filter((line): line is string => typeof line === "string" && line !== ""),
        buyer.email ?? null,
      ),
      lines: [
        {
          description: receipt.description,
          quantity: receipt.seats ?? 1,
          amount: receipt.amount + receipt.discount + receipt.credit,
        },
      ],
      discount: receipt.discount,
      credit_applied: receipt.credit,
      payment: {
        reference: receipt.reference,
        provider: receipt.provider,
        method:
          receipt.provider === "manual" ? null : { brand: "visa", last4: "4242", type: "card" },
      },
      refunds:
        receipt.refunded > 0
          ? [{ amount: receipt.refunded, date: new Date(receipt.issuedAt).toISOString() }]
          : [],
    };
  };

  return {
    reset: () => {
      receipts = [];
      redemptions = [];
      details = new Map();
      nextReceipt = 1;
      nextRedemption = 1;
      coupons = seedCoupons();
      nextCoupon = coupons.length + 1;
      redeemKeys.clear();
      state.couponsOn = true;
    },
    control: (body: Record<string, unknown>) => {
      if (typeof body.couponsOn === "boolean") state.couponsOn = body.couponsOn;
      // `limitCoupon: { code, plans }`: the coupon is only for those plans
      const limit = body.limitCoupon as { code: string; plans: string[] } | undefined;
      const limited = limit === undefined ? undefined : find(limit.code);
      if (limit !== undefined && limited !== undefined) limited.plans = limit.plans;
      return {
        coupons: coupons.map((coupon) => ({
          id: coupon.id,
          code: coupon.code,
          redeemed: coupon.redeemed,
          archived: coupon.archived,
        })),
        receipts: receipts.map((receipt) => ({
          id: receipt.id,
          reference: receipt.reference,
          amount: receipt.amount,
        })),
        redeemed: redemptions.map((item) => item.code),
      };
    },
    quote,
    check,
    discountFor,
    consume,
    /** The receipt of a payment as the platform reads it (`GET /payments/:id/receipt`), or `undefined` while none exists. */
    receiptOfPayment: (paymentId: number) => {
      const receipt = receipts.find((item) => item.paymentId === paymentId);
      return receipt === undefined
        ? undefined
        : { json: fullOf(receipt), pdf: PDF, number: summaryOf(receipt).number };
    },
    /** A refund was made on a payment: its receipt keeps the total given back. */
    refunded: (paymentId: number, total: number): void => {
      const receipt = receipts.find((item) => item.paymentId === paymentId);
      if (receipt !== undefined) receipt.refunded = total;
    },
    /** `/coupon/*`: the coupons of the platform. `allow` says whether the person holds a permission. */
    adminRoute: (call: Call, allow: (permission: string) => boolean): Reply | null => {
      const { method, path, query, body } = call;
      if (!path.startsWith("/coupon/")) return null;
      if (!state.couponsOn) return refuse(404, null);
      const denied: Reply = { status: 403, body: envelope(403, "Forbidden", null) };
      const bad = (field: string, code: string): Reply => ({
        status: 400,
        body: envelope(400, "Bad Request", { errors: [{ field, code }] }),
      });
      const wireOf = (coupon: AdminCoupon) => ({
        id: coupon.id,
        code: coupon.code,
        name: coupon.name,
        discount_type: coupon.type,
        percent_off: coupon.percentOff,
        amount_off: coupon.amountOff,
        currency: coupon.currency,
        duration: coupon.duration,
        duration_periods: coupon.duration === "repeating" ? coupon.charges : null,
        max_redemptions: coupon.maxRedemptions,
        redeemed_count: coupon.redeemed,
        max_per_owner: coupon.maxPerOwner,
        expires_at: coupon.expiresAt,
        applies_to_plans: coupon.plans,
        applies_to_prices: coupon.prices,
        status: coupon.archived ? "archived" : "active",
        created_date: coupon.createdAt,
      });
      const one = (): AdminCoupon | undefined =>
        coupons.find((coupon) => coupon.id === Number(query.get("id")));
      // What the screens of the customer need: the limits and the day are read from the body
      const limits = (target: AdminCoupon): Reply | null => {
        if (typeof body.name !== "string" || body.name.trim() === "")
          return bad("name", "required");
        target.name = body.name.trim();
        target.maxRedemptions =
          typeof body.max_redemptions === "number" ? body.max_redemptions : null;
        if (typeof body.max_per_owner === "number") target.maxPerOwner = body.max_per_owner;
        target.expiresAt = typeof body.expires_at === "string" ? body.expires_at : null;
        target.plans = Array.isArray(body.applies_to_plans)
          ? body.applies_to_plans.map(String)
          : [];
        target.prices = Array.isArray(body.applies_to_prices)
          ? body.applies_to_prices.map(Number)
          : [];
        return null;
      };
      if (method === "GET" && path === "/coupon/get_all") {
        if (!allow("coupon.get_all")) return denied;
        const q = (query.get("q") ?? "").toLowerCase();
        const status = query.get("status");
        const type = query.get("discount_type");
        const sort = query.get("sort") ?? "created_date";
        const direction = query.get("order") === "asc" ? 1 : -1;
        const key = (coupon: AdminCoupon): string | number =>
          sort === "code"
            ? coupon.code
            : sort === "name"
              ? coupon.name
              : sort === "redeemed_count"
                ? coupon.redeemed
                : sort === "expires_at"
                  ? (coupon.expiresAt ?? "")
                  : coupon.createdAt;
        const rows = coupons
          .filter(
            (coupon) =>
              (q === "" ||
                coupon.code.toLowerCase().includes(q) ||
                coupon.name.toLowerCase().includes(q)) &&
              (status === null ||
                status === "" ||
                (coupon.archived ? "archived" : "active") === status) &&
              (type === null || type === "" || coupon.type === type),
          )
          .sort((a, b) => {
            const left = key(a);
            const right = key(b);
            return (left < right ? -1 : left > right ? 1 : a.id - b.id) * direction;
          });
        const size = Math.min(200, Math.max(1, Number(query.get("size") ?? 25) || 25));
        const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
        return ok(rows.slice((page - 1) * size, page * size).map(wireOf), {
          pagination: {
            total: rows.length,
            page,
            size,
            total_pages: Math.max(1, Math.ceil(rows.length / size)),
          },
        });
      }
      if (method === "GET" && path === "/coupon/get") {
        if (!allow("coupon.get_by_id")) return denied;
        const found = one();
        return found === undefined ? refuse(404, null) : ok(wireOf(found));
      }
      if (method === "POST" && path === "/coupon/add") {
        if (!allow("coupon.create")) return denied;
        const code = String(body.code ?? "").toUpperCase();
        if (!/^[A-Z0-9][A-Z0-9_-]{1,49}$/.test(code)) return bad("code", "format");
        if (coupons.some((coupon) => coupon.code === code)) return refuse(409, null);
        const type = body.discount_type === "amount" ? "amount" : "percent";
        if (
          type === "percent" &&
          !(Number(body.percent_off) >= 1 && Number(body.percent_off) <= 100)
        )
          return bad("percent_off", "range");
        if (type === "amount" && !(Number(body.amount_off) > 0)) return bad("amount_off", "range");
        const currency = sentCurrency(body.currency);
        if (type === "amount" && currency === null) return bad("currency", "invalid");
        const duration =
          body.duration === "repeating" || body.duration === "forever" ? body.duration : "once";
        if (duration === "repeating" && !(Number(body.duration_periods) >= 1))
          return bad("duration_periods", "range");
        const made: AdminCoupon = {
          id: nextCoupon++,
          code,
          name: "",
          type,
          percentOff: type === "percent" ? Number(body.percent_off) : null,
          amountOff: type === "amount" ? Number(body.amount_off) : null,
          duration,
          charges:
            duration === "once"
              ? 1
              : duration === "repeating"
                ? Number(body.duration_periods)
                : null,
          problem: null,
          currency: type === "amount" ? currency : null,
          archived: false,
          expiresAt: null,
          maxRedemptions: null,
          maxPerOwner: 1,
          redeemed: 0,
          plans: [],
          prices: [],
          createdAt: new Date().toISOString(),
        };
        const refused = limits(made);
        if (refused !== null) return refused;
        coupons.push(made);
        return ok(wireOf(made));
      }
      if (method === "PUT" && path === "/coupon/edit") {
        if (!allow("coupon.update")) return denied;
        const found = one();
        if (found === undefined) return refuse(404, null);
        if (found.archived) return refuse(409, null);
        return limits(found) ?? ok(wireOf(found));
      }
      if (method === "POST" && path === "/coupon/archive") {
        if (!allow("coupon.update")) return denied;
        const found = one();
        if (found === undefined) return refuse(404, null);
        if (found.archived) return refuse(409, null);
        found.archived = true;
        return ok(wireOf(found));
      }
      if (method === "DELETE" && path === "/coupon/delete") {
        if (!allow("coupon.delete")) return denied;
        const found = one();
        if (found === undefined) return refuse(404, null);
        if (found.redeemed > 0) return refuse(409, null);
        coupons = coupons.filter((coupon) => coupon !== found);
        return ok(null);
      }
      return null;
    },
    /** A receipt for a payment of money that went through. */
    issue: (input: Omit<Receipt, "id" | "issuedAt" | "refunded">): void => {
      if (input.amount <= 0) return;
      receipts.push({ ...input, id: nextReceipt++, issuedAt: Date.now(), refunded: 0 });
    },
    /** `/me/coupons*`, `/me/receipts*` and `/me/billing_details`: only what belongs to the owner. */
    route: (
      call: Call,
      owner: string,
      // What a price costs for these many seats (`null`: the call said no number)
      price: (id: number, seats: string | null) => { amount: number; currency: string } | undefined,
    ): Reply | null => {
      const { method, path, query, body } = call;
      if (method === "GET" && path === "/me/coupons/quote")
        return quote(
          owner,
          query.get("code"),
          price(Number(query.get("price_id")), query.get("quantity")),
        );
      if (method === "GET" && path === "/me/coupons") {
        if (!state.couponsOn) return refuse(404, null);
        return ok(redemptions.filter((item) => item.owner === owner).map(redemptionWire));
      }
      if (method === "POST" && path === "/me/coupons/redeem") {
        if (!state.couponsOn) return refuse(404, null);
        const key = call.idempotencyKey ?? "";
        const again = redeemKeys.get(`${owner}:${key}`);
        if (again !== undefined) return again;
        const found = problemOf(body.code, owner);
        if ("status" in found) return found;
        const made = { id: nextRedemption++, owner, code: found.code, left: found.charges };
        redemptions.push(made);
        found.redeemed += 1;
        const reply = ok(redemptionWire(made));
        redeemKeys.set(`${owner}:${key}`, reply);
        return reply;
      }
      if (method === "GET" && path === "/me/receipts") {
        const rows = receipts
          .filter((receipt) => receipt.owner === owner)
          .sort((a, b) => b.id - a.id)
          .map(summaryOf);
        return ok(rows, { pagination: { total: rows.length, page: 1, size: 100, total_pages: 1 } });
      }
      if (method === "GET" && (path === "/me/receipts/get" || path === "/me/receipts/pdf")) {
        const receipt = receipts.find(
          (item) => item.id === Number(query.get("id")) && item.owner === owner,
        );
        if (receipt === undefined) return refuse(404, "not_found");
        if (path === "/me/receipts/get") return ok(fullOf(receipt));
        return {
          status: 200,
          body: null,
          raw: {
            type: "application/pdf",
            bytes: PDF,
            disposition: `attachment; filename="${summaryOf(receipt).number}.pdf"`,
          },
        };
      }
      if (path === "/me/billing_details" && (method === "GET" || method === "PUT")) {
        const current = detailsOf(owner);
        if (method === "PUT") {
          for (const field of FIELDS) {
            if (!(field in body)) continue;
            const value = body[field];
            if (value !== null && typeof value !== "string")
              return { status: 400, body: envelope(400, "Bad Request", { field }) };
            current[field] = value === "" ? null : value;
          }
          if (typeof current.country === "string" && !/^[A-Z]{2}$/.test(current.country))
            return {
              status: 400,
              body: envelope(400, "Bad Request", {
                errors: [{ field: "country", code: "format" }],
              }),
            };
        }
        return ok({ ...current, updated_date: new Date().toISOString() });
      }
      return null;
    },
  };
}
