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

const COUPONS: readonly CouponDef[] = [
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
  const redeemKeys = new Map<string, Reply>();
  const state = { couponsOn: true };

  const find = (code: unknown): CouponDef | undefined =>
    COUPONS.find(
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

  const problemOf = (code: unknown): Reply | CouponDef => {
    const coupon = find(code);
    if (coupon === undefined) return refuse(404, "not_found");
    if (coupon.problem !== null) return refuse(409, coupon.problem);
    return coupon;
  };

  const quote = (code: unknown, price: { amount: number; currency: string } | undefined): Reply => {
    if (!state.couponsOn) return refuse(404, null);
    const coupon = problemOf(code);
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

  /** What the next charge of an owner loses to a coupon: the one sent with the payment, else the ones it redeemed. */
  const discountFor = (owner: string, amount: number, code: unknown): number => {
    if (typeof code === "string" && code !== "") {
      const coupon = find(code);
      return coupon === undefined || coupon.problem !== null ? 0 : takeOff(coupon, amount);
    }
    const mine = redemptions.filter(
      (item) => item.owner === owner && (item.left === null || item.left > 0),
    );
    let left = amount;
    for (const item of mine) {
      const coupon = COUPONS.find((candidate) => candidate.code === item.code);
      if (coupon !== undefined) left -= takeOff(coupon, left);
    }
    return amount - left;
  };

  /** The coupon sent with a payment, checked as the backend does: `null` when it is fine, the refusal otherwise. */
  const check = (code: unknown): Reply | null => {
    if (code === undefined || code === null || code === "") return null;
    if (!state.couponsOn) return refuse(404, null);
    const found = problemOf(code);
    return "status" in found ? found : null;
  };

  /** A coupon sent with a payment that went through is used up (the ones that last once). */
  const consume = (owner: string, code: unknown): void => {
    if (typeof code !== "string" || code === "") return;
    const coupon = find(code);
    if (coupon === undefined) return;
    const found = redemptions.find((item) => item.owner === owner && item.code === coupon.code);
    if (found !== undefined && found.left !== null) found.left -= 1;
  };

  const redemptionWire = (item: (typeof redemptions)[number]) => {
    const coupon = COUPONS.find((candidate) => candidate.code === item.code);
    return {
      id: item.id,
      code: item.code,
      name: coupon?.name ?? null,
      discount_type: coupon?.type ?? null,
      percent_off: coupon?.percentOff ?? null,
      amount_off: coupon?.amountOff ?? null,
      currency: coupon?.type === "amount" ? "USD" : null,
      duration: coupon?.duration ?? null,
      uses_left: item.left,
      status: item.left === null || item.left > 0 ? "active" : "used",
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
          quantity: 1,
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
      redeemKeys.clear();
      state.couponsOn = true;
    },
    control: (body: Record<string, unknown>) => {
      if (typeof body.couponsOn === "boolean") state.couponsOn = body.couponsOn;
      return {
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
    /** A receipt for a payment of money that went through. */
    issue: (input: Omit<Receipt, "id" | "issuedAt" | "refunded">): void => {
      if (input.amount <= 0) return;
      receipts.push({ ...input, id: nextReceipt++, issuedAt: Date.now(), refunded: 0 });
    },
    /** `/me/coupons*`, `/me/receipts*` and `/me/billing_details`: only what belongs to the owner. */
    route: (
      call: Call,
      owner: string,
      price: (id: number) => { amount: number; currency: string } | undefined,
    ): Reply | null => {
      const { method, path, query, body } = call;
      if (method === "GET" && path === "/me/coupons/quote")
        return quote(query.get("code"), price(Number(query.get("price_id"))));
      if (method === "GET" && path === "/me/coupons") {
        if (!state.couponsOn) return refuse(404, null);
        return ok(redemptions.filter((item) => item.owner === owner).map(redemptionWire));
      }
      if (method === "POST" && path === "/me/coupons/redeem") {
        if (!state.couponsOn) return refuse(404, null);
        const key = call.idempotencyKey ?? "";
        const again = redeemKeys.get(`${owner}:${key}`);
        if (again !== undefined) return again;
        const found = problemOf(body.code);
        if ("status" in found) return found;
        const reply = (() => {
          const existing = redemptions.find(
            (item) => item.owner === owner && item.code === found.code,
          );
          if (existing !== undefined) return ok(redemptionWire(existing));
          const made = { id: nextRedemption++, owner, code: found.code, left: found.charges };
          redemptions.push(made);
          return ok(redemptionWire(made));
        })();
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
