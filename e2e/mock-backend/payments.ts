import type { Call, Reply } from "./platform";

/**
 * The payments of the mock backend (module payments): the providers `GET /plans` offers, the payment a subscription
 * call starts, `GET /me/payments`, `GET /me/payments/:id` and `POST /me/payments/:id/confirm`. A payment that goes
 * through a hosted page stays `pending` until it has been asked about `pollsToSucceed` times, then ends the way
 * `redirectOutcome` says. The fake provider takes the four test tokens of the real one. Test-only: `control`
 * (`/__billing`) picks the providers, the outcome and the next action, and reports what was charged.
 */

const WEB = "http://localhost:3101";

type ProviderSet = "off" | "fake" | "all" | "cardless";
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
  polls: number;
  settledAt: number | null;
  /** What a success does (starts the subscription, applies the change, extends the period). */
  apply: (() => unknown) | null;
  subscription: unknown;
  key: string;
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
  apply: () => unknown;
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

export function createPaymentsMock() {
  let records: PaymentRecord[] = [];
  let nextId = 1;
  const state = {
    providers: "fake" as ProviderSet,
    pollsToSucceed: 2,
    redirectOutcome: "succeeded" as Outcome,
    forced: null as Forced,
    blocked: false,
    lastConfirm: null as Record<string, unknown> | null,
    /** How many times `POST /me/payments/:id/confirm` was called (the return page asks once on arrival). */
    confirms: 0,
  };

  const providers = (): Record<string, unknown>[] => {
    const fake = {
      name: "fake",
      flows: ["direct", "redirect"],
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
    if (state.providers === "off") return [];
    if (state.providers === "fake") return [fake];
    if (state.providers === "cardless") return [paypal];
    return [stripe, paypal, fake];
  };

  const nextActionOf = (record: PaymentRecord): Record<string, unknown> => {
    if (record.status === "requires_action" && state.forced !== null)
      return { type: state.forced, url: null };
    if (record.status === "pending" && record.flow === "redirect")
      return {
        type: "redirect",
        url: `${WEB}/billing/return?payment=${encodeURIComponent(record.reference)}`,
      };
    return { type: "none", url: null };
  };

  const wire = (record: PaymentRecord) => ({
    id: record.id,
    reference: record.reference,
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
  });

  const settle = (record: PaymentRecord, status: string, failure: string | null = null) => {
    record.status = status;
    record.failure = failure;
    record.settledAt = Date.now();
    if (status === "succeeded" && record.apply !== null) {
      record.subscription = record.apply();
      record.apply = null;
    }
  };

  /** Each question about a payment that waits for its hosted page moves it one step closer to its end. */
  const poll = (record: PaymentRecord) => {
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
      Object.assign(state, {
        providers: "fake",
        pollsToSucceed: 2,
        redirectOutcome: "succeeded",
        forced: null,
        blocked: false,
        lastConfirm: null,
        confirms: 0,
      });
    },
    /** The providers `GET /plans` lists. */
    providers,
    offered: (): boolean => providers().length > 0,
    /** `/__billing`: which providers, how a hosted payment ends, and what has been charged. */
    control: (body: Record<string, unknown>) => {
      if (["off", "fake", "all", "cardless"].includes(String(body.providers)))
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
        })),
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
      };
      records.push(record);
      if (flow === "direct") {
        if (token === "fake_tok_decline") settle(record, "failed", "card_declined");
        // As the real backend: a provider that cannot be reached answers 200 with the payment `unknown` (the result is
        // checked later), and from then on new payments are refused with `409 payment_being_verified`
        else if (token === "fake_tok_timeout" || token === "fake_tok_unreachable") {
          settle(record, "unknown");
          state.blocked = true;
        } else settle(record, "succeeded");
      } else if (state.forced !== null) record.status = "requires_action";
      return answer(record);
    },
    /** `/me/payments*`: only the payments of the owner. */
    route: (call: Call, owner: string): Reply | null => {
      const { method, path, query, body } = call;
      if (!path.startsWith("/me/payments")) return null;
      if (method === "GET" && path === "/me/payments") {
        const q = (query.get("q") ?? "").toLowerCase();
        const rows = records
          .filter((record) => record.owner === owner)
          .filter((record) => q === "" || record.reference.toLowerCase().includes(q))
          .map(wire);
        return ok(rows, {
          pagination: { total: rows.length, page: 1, size: 25, total_pages: 1 },
        });
      }
      const one = /^\/me\/payments\/(\d+)(\/confirm)?$/.exec(path);
      if (one === null) return null;
      const record = records.find((item) => item.id === Number(one[1]) && item.owner === owner);
      if (record === undefined) return refuse(404, "not_found");
      if (method === "GET" && one[2] === undefined) {
        poll(record);
        return ok(wire(record));
      }
      if (method === "POST" && one[2] !== undefined) {
        state.lastConfirm = (body.return ?? null) as Record<string, unknown> | null;
        state.confirms += 1;
        poll(record);
        return ok(wire(record));
      }
      return null;
    },
  };
}
