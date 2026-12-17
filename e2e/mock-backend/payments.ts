import { E2E } from "../env";
import type { createBillingExtrasMock } from "./billing-extras";
import { createPaymentsAdminMock, type EventRecord, type RefundRecord } from "./payments-admin";
import type { Call, Reply } from "./platform";

/**
 * The payments of the mock backend (module payments): the providers `GET /plans` offers, the payment a subscription
 * call starts, `GET /me/payments`, `GET /me/payments/:id` and `POST /me/payments/:id/confirm`. A payment that goes
 * through a hosted page stays `pending` until it has been asked about `pollsToSucceed` times, then ends the way
 * `redirectOutcome` says. The fake provider takes the four test tokens of the real one. Test-only: `control`
 * (`/__billing`) picks the providers, the outcome and the next action, and reports what was charged.
 */

const WEB = E2E.webOrigin;

type Extras = ReturnType<typeof createBillingExtrasMock>;
type ProviderSet = "off" | "fake" | "all" | "cardless" | "full" | "manual";
type Outcome = "succeeded" | "failed" | "unknown" | "refunded" | "never";
type Forced = "authenticate" | "embedded" | "manual_instructions" | null;

export interface PaymentRecord {
  id: number;
  reference: string;
  owner: string;
  amount: number;
  currency: string;
  status: string;
  provider: string;
  flow: string;
  purpose: string;
  failure: string | null;
  /** The id of the payment AT the provider: the test pages carry it in their address. */
  pid: string;
  createdAt: number;
  planCode: string | null;
  description: string;
  /** The seats this payment paid, with a price per person. */
  seats: number | null;
  discount: number;
  credit: number;
  couponCode: string | null;
  proofs: Proof[];
  /** What the platform gave back (`/payments/:id/refund`) and the webhooks the provider sent. */
  refunds: RefundRecord[];
  events: EventRecord[];
  polls: number;
  settledAt: number | null;
  /** What a success does (starts the subscription, applies the change, extends the period). */
  apply:
    | ((paid?: { id: number; reference: string; amount: number; currency: string }) => unknown)
    | null;
  subscription: unknown;
  key: string;
  /** The address the pages of the provider send the person back to: the main one, or the own domain of the company. */
  back: string;
}

export interface Proof {
  id: number;
  file_name: string;
  content_type: string;
  size: number;
  status: string;
  review_note: string | null;
  created_date: string;
}

export interface StartPayment {
  owner: string;
  amount: number;
  currency: string;
  purpose: string;
  provider: unknown;
  flow: unknown;
  token: unknown;
  key: string;
  /** What the payment buys; it gets the payment that went through (the credit history links a purchase to it). */
  apply: (paid?: { id: number; reference: string; amount: number; currency: string }) => unknown;
  /** What the receipt says and what was taken off the price (the subscriptions mock works them out). */
  description?: string;
  seats?: number | null;
  planCode?: string;
  discount?: number;
  credit?: number;
  coupon?: unknown;
}

const envelope = (
  status: number,
  message: string,
  data: unknown,
  info: string | null,
  extra = {},
) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
  ...extra,
});
const ok = (data: unknown, extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, "Success", extra),
});
const refuse = (status: number, reason: string | null): Reply => ({
  status,
  body: envelope(
    status,
    status === 404 ? "Not Found" : status === 409 ? "Conflict" : "Bad Request",
    reason === null ? null : { reason },
    "INTERNAL-ONLY payment rule",
  ),
});

export function createPaymentsMock(extras: Extras) {
  let records: PaymentRecord[] = [];
  let nextId = 1;
  let nextProof = 1;
  const state = {
    providers: "fake" as ProviderSet,
    pollsToSucceed: 2,
    redirectOutcome: "succeeded" as Outcome,
    forced: null as Forced,
    blocked: false,
    lastConfirm: null as Record<string, unknown> | null,
    /** The credit of the owner for the time it did not use: it comes off the next charge, and a payment spends it. */
    credit: 0,
    /** What canceling a payment finds out: it was open, it was already charged, or its provider does not answer. */
    cancelFinds: "canceled" as "canceled" | "succeeded" | "unknown",
    /** Where a browser reaches this mock (the test pages are on it). */
    origin: `http://localhost:${E2E.mockPort}`,
    /** Where the payment of this request comes back to (`return_host`, already checked by the server of the mock). */
    back: WEB,
    /** How many times `POST /me/payments/:id/confirm` was called (the return page asks once on arrival). */
    confirms: 0,
  };

  const providers = (): Record<string, unknown>[] => {
    const fake = {
      name: "fake",
      flows: ["direct", "redirect", "embedded"],
      renews_automatically: true,
      saves_card_for_trial: true,
    };
    const stripe = {
      name: "stripe",
      flows: ["redirect"],
      renews_automatically: true,
      saves_card_for_trial: true,
    };
    const paypal = {
      name: "paypal",
      flows: ["redirect"],
      renews_automatically: false,
      saves_card_for_trial: false,
    };
    const manual = {
      name: "manual",
      flows: ["manual"],
      renews_automatically: false,
      saves_card_for_trial: false,
    };
    if (state.providers === "off") return [];
    if (state.providers === "fake") return [fake];
    if (state.providers === "cardless") return [paypal];
    if (state.providers === "manual") return [manual];
    if (state.providers === "full") return [stripe, paypal, fake, manual];
    return [stripe, paypal, fake];
  };

  const nextActionOf = (record: PaymentRecord): Record<string, unknown> => {
    if (record.status === "requires_action" && state.forced !== null)
      return { type: state.forced, url: null };
    if (record.status === "pending" && record.flow === "redirect")
      return {
        type: "redirect",
        url: `${record.back}/billing/return?payment=${encodeURIComponent(record.reference)}`,
      };
    // As the real test provider: 3-D Secure has a secret that means nothing to an SDK AND the page of the bank
    if (record.status === "requires_action" && record.flow === "direct")
      return {
        type: "authenticate",
        provider: "fake",
        client_secret: `${record.pid}_secret_fake`,
        url: `${state.origin}/payments/fake/checkout/3ds?payment=${record.pid}`,
      };
    if (record.status === "pending" && record.flow === "embedded")
      return {
        type: "embedded",
        provider: "fake",
        client_secret: `${record.pid}_secret_fake`,
        iframe_url: `${state.origin}/payments/fake/checkout/embedded?payment=${record.pid}`,
      };
    if (record.status === "pending" && record.flow === "manual")
      return {
        type: "manual_instructions",
        method: "BANK_TRANSFER",
        reference: record.reference,
        amount: record.amount,
        currency: record.currency,
        amount_display: `${(record.amount / 100).toFixed(2)} ${record.currency}`,
        instructions: {
          label: "Bank transfer",
          bank: "Banco Test",
          account: "CR05 0152 0200 1026 2840 66",
          holder: "Tenshi Demo SA",
          instructions: "Write the reference in the concept of the transfer.",
        },
        upload_url: `/me/payments/${String(record.id)}/proof`,
      };
    return { type: "none", url: null };
  };

  const wire = (record: PaymentRecord) => ({
    id: record.id,
    reference: record.reference,
    // Here the owner is the company (`org-1`) or the email of a person without companies
    organization_id: record.owner.includes("@") ? null : record.owner,
    amount: record.amount,
    currency: record.currency,
    status: record.status,
    provider: record.provider,
    purpose: record.purpose,
    failure_reason: record.failure,
    succeeded_at:
      record.status === "succeeded" && record.settledAt !== null
        ? new Date(record.settledAt).toISOString()
        : null,
    next_action: nextActionOf(record),
    flow: record.flow,
    amount_refunded:
      record.refunds.length === 0
        ? record.status === "refunded"
          ? record.amount
          : 0
        : admin.refundedOf(record),
    created_date: new Date(record.createdAt).toISOString(),
    plan_code: record.planCode,
    quantity: record.seats,
  });

  const settle = (record: PaymentRecord, status: string, failure: string | null = null) => {
    record.status = status;
    record.failure = failure;
    record.settledAt = Date.now();
    if (status === "succeeded" && record.apply !== null) {
      record.subscription = record.apply({
        id: record.id,
        reference: record.reference,
        amount: record.amount,
        currency: record.currency,
      });
      record.apply = null;
      extras.consume(record.owner, record.couponCode);
      state.credit = Math.max(0, state.credit - record.credit);
      extras.issue({
        owner: record.owner,
        paymentId: record.id,
        reference: record.reference,
        provider: record.provider,
        currency: record.currency,
        amount: record.amount,
        discount: record.discount,
        credit: record.credit,
        description: record.description,
        seats: record.seats,
      });
    }
  };

  const admin = createPaymentsAdminMock({
    records: () => records,
    settle,
    wire,
    extras,
  });

  /** Each question about a payment that waits for its hosted page moves it one step closer to its end. */
  const poll = (record: PaymentRecord) => {
    // Only a payment that goes through the hosted page of a provider is moved by the questions about it; the test pages,
    // the 3-D Secure and the transfers are decided by what the person (or the admin) does
    if (record.flow !== "redirect") return;
    record.polls += 1;
    if (record.status !== "pending" || record.polls < state.pollsToSucceed) return;
    if (state.redirectOutcome === "never") return;
    if (state.redirectOutcome === "failed") settle(record, "failed", "card_declined");
    else if (state.redirectOutcome === "unknown") {
      settle(record, "unknown");
      state.blocked = true;
    } else if (state.redirectOutcome === "refunded") settle(record, "refunded");
    else settle(record, "succeeded");
  };

  const PROOF_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

  /** `POST /me/payments/:id/proof`: one file (multipart) for a transfer that waits. */
  const proofOf = (record: PaymentRecord, call: Call): Reply => {
    if (record.flow !== "manual") return refuse(400, "flow_not_supported");
    if (record.status !== "pending") return refuse(409, "invalid_transition");
    const raw = call.raw;
    const boundary = /boundary=([^;]+)/.exec(call.contentType ?? "")?.[1];
    if (raw === undefined || boundary === undefined) return refuse(400, "invalid_request");
    const head = raw.indexOf("\r\n\r\n");
    const end = raw.lastIndexOf(`\r\n--${boundary}`);
    if (head < 0 || end < head) return refuse(400, "invalid_request");
    const header = raw.subarray(0, head).toString("latin1");
    const name = /filename="([^"]*)"/.exec(header)?.[1] ?? "";
    const type = (/content-type:\s*([^\r\n]+)/i.exec(header)?.[1] ?? "").trim().toLowerCase();
    const size = end - (head + 4);
    if (name === "" || size <= 0 || !PROOF_TYPES.includes(type))
      return refuse(400, "invalid_request");
    if (size > 5 * 1024 * 1024) return refuse(400, "invalid_request");
    const proof: Proof = {
      id: nextProof++,
      file_name: name,
      content_type: type,
      size,
      status: "submitted",
      review_note: null,
      created_date: new Date().toISOString(),
    };
    record.proofs.push(proof);
    return ok(proof);
  };

  const WHERE: Record<string, string> = {
    "": "checkout",
    "/embedded": "embedded",
    "/3ds": "3ds",
  };
  const LABELS: Record<string, string> = {
    pay_save: "Pay and save the card",
    pay_once: "Pay once",
    decline: "Decline",
    cancel: "Cancel",
    approve: "Approve",
    fail: "Fail",
  };
  const BUTTONS: Record<string, string[]> = {
    checkout: ["pay_save", "pay_once", "decline", "cancel"],
    embedded: ["pay_save", "pay_once", "decline", "cancel"],
    "3ds": ["approve", "fail"],
  };
  const html = (title: string, inner: string, script = ""): string =>
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body><main><p role="note">Test provider: no real money moves.</p>${inner}</main>${script}</body></html>`;

  /** The pages of the test provider, like the real backend's: the page with buttons, and what a button does. */
  const fakePage = (
    method: string,
    path: string,
    query: URLSearchParams,
    form: string,
  ): { status: number; html: string; location?: string } => {
    const base = "/payments/fake/checkout";
    const rest = path.slice(base.length);
    if (method === "GET" && rest in WHERE) {
      const view = WHERE[rest] as string;
      const record = records.find((item) => item.pid === query.get("payment"));
      if (record === undefined)
        return { status: 404, html: html("Not found", "<h1>Payment not found</h1>") };
      const waiting = view === "3ds" ? "requires_action" : "pending";
      if (record.status !== waiting)
        return {
          status: 200,
          html: html(
            "Payment closed",
            `<h1>This payment is already closed</h1><p>${record.status}</p>`,
          ),
        };
      const buttons = (BUTTONS[view] ?? [])
        .map(
          (result) =>
            `<button type="submit" formaction="${base}/${record.pid}/${result}">${LABELS[result]}</button>`,
        )
        .join("");
      return {
        status: 200,
        html: html(
          "Test checkout",
          `<h1>${view === "3ds" ? "Bank authentication (3-D Secure)" : "Test checkout"}</h1><p>${(record.amount / 100).toFixed(2)} ${record.currency}</p><p>${record.reference}</p><form method="post" action="${base}/${record.pid}/approve"><input type="hidden" name="view" value="${view}">${buttons}</form>`,
        ),
      };
    }
    const press = /^\/([A-Za-z0-9_-]+)\/(pay_save|pay_once|decline|cancel|approve|fail)$/.exec(
      rest,
    );
    if (method === "POST" && press !== null) {
      const record = records.find((item) => item.pid === press[1]);
      if (record === undefined)
        return { status: 404, html: html("Not found", "<h1>Payment not found</h1>") };
      const result = press[2];
      const view = new URLSearchParams(form).get("view");
      if (record.status === "pending" || record.status === "requires_action") {
        if (result === "decline") settle(record, "failed", "card_declined");
        else if (result === "fail") settle(record, "failed", "authentication_failed");
        else if (result === "cancel") settle(record, "canceled");
        else settle(record, "succeeded");
      }
      if (view === "embedded") {
        const message = JSON.stringify({
          type: "tenshi:fake-payment",
          payment: record.pid,
          status: record.status,
        });
        return {
          status: 200,
          html: html(
            "Payment sent",
            "<h1>Payment sent.</h1>",
            `<script>window.parent.postMessage(${message}, ${JSON.stringify(record.back)});</script>`,
          ),
        };
      }
      return {
        status: 303,
        html: "",
        location: `${record.back}/billing/return?payment=${encodeURIComponent(record.reference)}`,
      };
    }
    return { status: 404, html: html("Not found", "<h1>Not found</h1>") };
  };

  const answer = (record: PaymentRecord): Reply =>
    ok({
      payment: wire(record),
      next_action: nextActionOf(record),
      subscription: record.subscription ?? null,
    });

  return {
    reset: () => {
      records = [];
      nextId = 1;
      nextProof = 1;
      admin.reset();
      Object.assign(state, {
        credit: 0,
        cancelFinds: "canceled",
        providers: "fake",
        pollsToSucceed: 2,
        redirectOutcome: "succeeded",
        forced: null,
        blocked: false,
        lastConfirm: null,
        confirms: 0,
      });
    },
    /** The credit of the owner for the time it did not use (a test sets it): it comes off the next charge. */
    credit: (): number => state.credit,
    /** The providers `GET /plans` lists. */
    providers,
    offered: (): boolean => providers().length > 0,
    /** A charge the credit and the coupon cover whole: there is no payment, and what it buys is given at once. */
    free: (input: {
      owner: string;
      coupon: string | null;
      credit: number;
      apply: () => unknown;
    }): Reply => {
      const subscription = input.apply();
      extras.consume(input.owner, input.coupon);
      state.credit = Math.max(0, state.credit - input.credit);
      return ok({ payment: null, next_action: { type: "none", url: null }, subscription });
    },
    /** `/__billing`: which providers, how a hosted payment ends, and what has been charged. */
    control: (body: Record<string, unknown>) => {
      if (["off", "fake", "all", "cardless", "full", "manual"].includes(String(body.providers)))
        state.providers = body.providers as ProviderSet;
      if (typeof body.pollsToSucceed === "number") state.pollsToSucceed = body.pollsToSucceed;
      if (
        ["succeeded", "failed", "unknown", "refunded", "never"].includes(
          String(body.redirectOutcome),
        )
      )
        state.redirectOutcome = body.redirectOutcome as Outcome;
      if ("forced" in body)
        state.forced =
          body.forced === "authenticate" ||
          body.forced === "embedded" ||
          body.forced === "manual_instructions"
            ? body.forced
            : null;
      if (typeof body.blocked === "boolean") state.blocked = body.blocked;
      if (typeof body.credit === "number") state.credit = body.credit;
      if (["canceled", "succeeded", "unknown"].includes(String(body.cancelFinds)))
        state.cancelFinds = body.cancelFinds as typeof state.cancelFinds;
      // The provider refused a try and its page is still open: the payment waits, with the reason of that try
      const refused = records.find((record) => record.id === Number(body.refuseTry));
      if (refused !== undefined) refused.failure = "card_declined";
      // Payments that already exist, as a list of the platform needs them: `seedPayments` is a list of partial records
      if (Array.isArray(body.seedPayments)) {
        for (const item of body.seedPayments as Record<string, unknown>[]) {
          const id = nextId++;
          const amount = typeof item.amount === "number" ? item.amount : 1000;
          const status = typeof item.status === "string" ? item.status : "succeeded";
          const manual = item.flow === "manual" || item.provider === "manual";
          const record: PaymentRecord = {
            id,
            pid: `fake_pay_${String(id)}`,
            createdAt:
              typeof item.createdAt === "string" ? new Date(item.createdAt).getTime() : Date.now(),
            planCode: typeof item.planCode === "string" ? item.planCode : "pro",
            description: "Pro plan",
            seats: null,
            discount: 0,
            credit: 0,
            couponCode: null,
            proofs: [],
            refunds: [],
            events: [],
            reference: `PAY-MK${String(id).padStart(6, "0")}`,
            owner: typeof item.owner === "string" ? item.owner : "sam.super@example.com",
            amount,
            currency: "USD",
            status,
            provider:
              typeof item.provider === "string" ? item.provider : manual ? "manual" : "fake",
            flow: typeof item.flow === "string" ? item.flow : manual ? "manual" : "direct",
            purpose: typeof item.purpose === "string" ? item.purpose : "subscription",
            failure: typeof item.failure === "string" ? item.failure : null,
            polls: 0,
            settledAt: status === "succeeded" ? Date.now() : null,
            apply: null,
            subscription: null,
            key: `seed-${String(id)}`,
            back: WEB,
          };
          const proofs = typeof item.proofs === "number" ? item.proofs : 0;
          for (let index = 0; index < proofs; index += 1)
            record.proofs.push({
              id: nextProof++,
              file_name: `receipt-${String(index + 1)}.png`,
              content_type: "image/png",
              size: 2048,
              status: "submitted",
              review_note: null,
              created_date: new Date().toISOString(),
            });
          if (item.events === true)
            record.events.push({
              id: id * 10,
              provider: record.provider,
              type: "payment.succeeded",
              status: "processed",
              error: null,
              receivedAt: Date.now(),
            });
          records.push(record);
          if (status === "succeeded")
            extras.issue({
              owner: record.owner,
              paymentId: record.id,
              reference: record.reference,
              provider: record.provider,
              currency: record.currency,
              amount: record.amount,
              discount: 0,
              credit: 0,
              description: record.description,
            });
        }
      }
      const adminState = admin.control(body);
      // An admin decides a transfer: the payment succeeds (and the plan starts) or fails
      const decided = records.find((record) => record.id === Number(body.approve ?? body.reject));
      if (decided !== undefined && decided.status === "pending") {
        if (body.approve !== undefined) {
          for (const proof of decided.proofs) proof.status = "approved";
          settle(decided, "succeeded");
        } else {
          for (const proof of decided.proofs) proof.status = "rejected";
          settle(decided, "failed", "rejected");
        }
      }
      return {
        payments: records.map((record) => ({
          id: record.id,
          reference: record.reference,
          amount: record.amount,
          status: record.status,
          provider: record.provider,
          flow: record.flow,
          purpose: record.purpose,
          key: record.key,
          back: record.back,
          proofs: record.proofs.length,
          refunded: admin.refundedOf(record),
          failure: record.failure,
        })),
        ...adminState,
        paymentState: { ...state },
        charged: records
          .filter((record) => record.status === "succeeded")
          .reduce((sum, record) => sum + record.amount, 0),
      };
    },
    /** Starts a payment for a subscription call; the answer is the one the call sends back. */
    start: (input: StartPayment): Reply => {
      // As the real backend: while a payment of the person is `unknown`, a new one is refused with this reason (the
      // 409 of an already canceled payment or a step that cannot be made comes with no reason at all)
      if (state.blocked) return refuse(409, "payment_being_verified");
      const flow = typeof input.flow === "string" ? input.flow : "redirect";
      const offered = providers().find((item) => item.name === input.provider);
      if (offered === undefined || !(offered.flows as string[]).includes(flow))
        return refuse(400, "invalid_request");
      const token = typeof input.token === "string" ? input.token : null;
      const id = nextId++;
      const record: PaymentRecord = {
        id,
        pid: `fake_pay_${String(id)}`,
        createdAt: Date.now(),
        planCode: input.planCode ?? null,
        description: input.description ?? "Subscription",
        seats: input.seats ?? null,
        discount: input.discount ?? 0,
        credit: input.credit ?? 0,
        couponCode: typeof input.coupon === "string" && input.coupon !== "" ? input.coupon : null,
        proofs: [],
        refunds: [],
        events: [],
        reference: `PAY-MK${String(id).padStart(6, "0")}`,
        owner: input.owner,
        amount: input.amount,
        currency: input.currency,
        status: "pending",
        provider: String(input.provider),
        flow,
        purpose: input.purpose,
        failure: null,
        polls: 0,
        settledAt: null,
        apply: input.apply,
        subscription: null,
        key: input.key,
        back: state.back,
      };
      records.push(record);
      if (flow === "direct") {
        if (token === "fake_tok_decline") settle(record, "failed", "card_declined");
        // As the real backend: a provider that cannot be reached answers 200 with the payment `unknown` (the result is
        // checked later), and from then on new payments are refused with `409 payment_being_verified`
        else if (token === "fake_tok_timeout" || token === "fake_tok_unreachable") {
          settle(record, "unknown");
          state.blocked = true;
        } else if (token === "fake_tok_3ds") record.status = "requires_action";
        else settle(record, "succeeded");
      } else if (state.forced !== null) record.status = "requires_action";
      return answer(record);
    },
    /** `/me/payments*`: only the payments of the owner. */
    route: (call: Call, owner: string): Reply | null => {
      const { method, path, query, body } = call;
      if (!path.startsWith("/me/payments")) return null;
      if (method === "GET" && path === "/me/payments") {
        const q = (query.get("q") ?? "").toLowerCase();
        const status = query.get("status");
        const sort = query.get("sort") ?? "created_date";
        const direction = query.get("order") === "asc" ? 1 : -1;
        const size = Math.min(Math.max(Number(query.get("size") ?? 25) || 25, 1), 200);
        const page = Math.max(Number(query.get("page") ?? 1) || 1, 1);
        const mine = records
          .filter((record) => record.owner === owner)
          .filter((record) => q === "" || record.reference.toLowerCase().includes(q))
          .filter((record) => status === null || status === "" || record.status === status)
          .sort((a, b) => {
            const left =
              sort === "amount" ? a.amount : sort === "status" ? a.status : a.createdAt || a.id;
            const right =
              sort === "amount" ? b.amount : sort === "status" ? b.status : b.createdAt || b.id;
            const order = left < right ? -1 : left > right ? 1 : a.id - b.id;
            return order * direction;
          });
        const rows = mine.slice((page - 1) * size, page * size).map(wire);
        return ok(rows, {
          pagination: {
            total: mine.length,
            page,
            size,
            total_pages: Math.max(1, Math.ceil(mine.length / size)),
          },
        });
      }
      const one = /^\/me\/payments\/(\d+)(\/(confirm|cancel|proof))?$/.exec(path);
      if (one === null) return null;
      const record = records.find((item) => item.id === Number(one[1]) && item.owner === owner);
      if (record === undefined) return refuse(404, "not_found");
      const action = one[3];
      if (method === "GET" && action === undefined) {
        poll(record);
        return ok({ ...wire(record), proofs: record.proofs });
      }
      if (method === "POST" && action === "confirm") {
        state.lastConfirm = (body.return ?? null) as Record<string, unknown> | null;
        state.confirms += 1;
        poll(record);
        return ok(wire(record));
      }
      if (method === "POST" && action === "cancel") {
        // Only a payment nobody decided: anything else is a 409 with no reason, as the real backend answers
        if (record.status !== "pending" && record.status !== "requires_action")
          return refuse(409, null);
        settle(record, state.cancelFinds);
        if (state.cancelFinds === "unknown") state.blocked = true;
        return ok(wire(record));
      }
      if (method === "POST" && action === "proof") return proofOf(record, call);
      return null;
    },
    /** `/payments*` of the platform (list, detail, decisions, refunds, receipts). */
    adminRoute: admin.route,
    /** The mock is reached at this origin: the test pages are on it. */
    setOrigin: (origin: string) => {
      state.origin = origin;
    },
    /** The own domain the payment of this request comes back to, or `null` for the main address. */
    setReturnHost: (host: string | null) => {
      state.back = host === null ? WEB : `http://${host}:${new URL(WEB).port}`;
    },
    /** The pages of the test provider and what their buttons do. */
    page: (method: string, path: string, query: URLSearchParams, form: string) =>
      fakePage(method, path, query, form),
  };
}
