import type { createBillingExtrasMock } from "./billing-extras";
import type { PaymentRecord } from "./payments";
import type { Call, Reply } from "./platform";

/**
 * The payments of the platform in the mock backend (module payments, `GET /payments`, `GET /payments/:id`, approve,
 * reject, refund, resolve, the receipt and the file of a receipt a customer uploaded). It answers as the real backend
 * does: a refusal is a status with a message and no stable code (`400` too much or not a transfer, `409` not in a state
 * for it, `422` the key was used for another body, `502` the provider did not answer). A manual payment is never sent
 * to a provider: its refund is only recorded, and it succeeds at once. Test-only: `control` (`/__billing`) picks what the
 * provider answers to the next refund (`refundOutcome`) and whether it can be reached (`providerDown`).
 */

type Extras = ReturnType<typeof createBillingExtrasMock>;
export type RefundOutcome = "succeeded" | "pending" | "unknown" | "failed";

export interface RefundRecord {
  id: number;
  amount: number;
  status: string;
  reason: string | null;
  createdBy: string;
  failure: string | null;
  createdAt: number;
}

export interface EventRecord {
  id: number;
  provider: string;
  type: string;
  status: string;
  error: string | null;
  receivedAt: number;
}

const envelope = (status: number, message: string, data: unknown, extra = {}) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY payment rule",
  ...extra,
});
const ok = (data: unknown, extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, extra),
});
const refuse = (status: number, field?: string): Reply => ({
  status,
  body: envelope(
    status,
    status === 404
      ? "Not Found"
      : status === 409
        ? "Conflict"
        : status === 502
          ? "Bad Gateway"
          : status === 403
            ? "Forbidden"
            : "Bad Request",
    field === undefined ? null : { errors: [{ field, code: "required" }] },
  ),
});

/** 1x1 transparent PNG: what a customer's receipt looks like in the tests. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);
const COMPANIES: Record<string, string> = { "org-1": "Acme Inc.", "org-2": "Globex" };

/** 2.1w: who paid, with names. A payment of a company also names the company; the payment of a person does not. */
const payerOf = (owner: string) =>
  owner.startsWith("org-")
    ? {
        organization: { id: owner, name: COMPANIES[owner] ?? owner },
        payer: { id: "user-olga", name: "Olga Owner", email: "olga@example.com" },
      }
    : { organization: null, payer: { id: owner, name: "", email: owner } };

const PDF = Buffer.from("%PDF-1.4\n%%EOF\n", "latin1");

export function createPaymentsAdminMock(context: {
  records: () => PaymentRecord[];
  settle: (record: PaymentRecord, status: string, failure?: string | null) => void;
  wire: (record: PaymentRecord) => Record<string, unknown>;
  extras: Extras;
}) {
  const state = { refundOutcome: "succeeded" as RefundOutcome, providerDown: false };
  let nextRefund = 1;
  const keys = new Map<string, { fingerprint: string; reply: Reply }>();

  const refundedOf = (record: PaymentRecord): number =>
    record.refunds
      .filter((item) => item.status === "succeeded")
      .reduce((sum, item) => sum + item.amount, 0);
  const openOf = (record: PaymentRecord): number =>
    record.refunds
      .filter((item) => item.status === "pending" || item.status === "unknown")
      .reduce((sum, item) => sum + item.amount, 0);

  const row = (record: PaymentRecord) => ({
    ...context.wire(record),
    user_id: record.owner,
    ...payerOf(record.owner),
    subscription_id: null,
  });
  const refundWire = (record: PaymentRecord, item: RefundRecord) => ({
    id: item.id,
    payment_id: record.id,
    amount: item.amount,
    currency: record.currency,
    status: item.status,
    reason: item.reason,
    created_by: item.createdBy,
    failure_reason: item.failure,
    created_date: new Date(item.createdAt).toISOString(),
  });

  /** The state of the payment after its refunds: the whole amount back, a part of it, or untouched. */
  const reconcile = (record: PaymentRecord): void => {
    const total = refundedOf(record);
    if (total >= record.amount) record.status = "refunded";
    else if (total > 0) record.status = "partially_refunded";
    else if (record.status === "refunded" || record.status === "partially_refunded")
      record.status = "succeeded";
    context.extras.refunded(record.id, total);
  };

  const detail = (record: PaymentRecord) => ({
    ...row(record),
    refunds: record.refunds.map((item) => refundWire(record, item)),
    proofs: record.proofs,
    events: record.events.map((item) => ({
      id: item.id,
      provider: item.provider,
      type: item.type,
      status: item.status,
      error: item.error,
      received_at: new Date(item.receivedAt).toISOString(),
    })),
  });

  const list = (call: Call): Reply => {
    const { query } = call;
    const q = (query.get("q") ?? "").toLowerCase();
    const same = (name: string, value: string): boolean =>
      (query.get(name) ?? "") === "" || query.get(name) === value;
    const from = query.get("created_date_from");
    const to = query.get("created_date_to");
    const sort = query.get("sort") ?? "created_date";
    const direction = query.get("order") === "asc" ? 1 : -1;
    const key = (record: PaymentRecord): string | number =>
      sort === "amount"
        ? record.amount
        : sort === "status"
          ? record.status
          : sort === "provider"
            ? record.provider
            : sort === "succeeded_at"
              ? (record.settledAt ?? 0)
              : record.createdAt;
    const rows = context
      .records()
      .filter(
        (record) =>
          (q === "" || record.reference.toLowerCase().includes(q)) &&
          same("status", record.status) &&
          same("provider", record.provider) &&
          same("flow", record.flow) &&
          same("user_id", record.owner) &&
          (from === null || record.createdAt >= new Date(from).getTime()) &&
          (to === null || record.createdAt <= new Date(to).getTime()),
      )
      .sort((a, b) => {
        const left = key(a);
        const right = key(b);
        return (left < right ? -1 : left > right ? 1 : a.id - b.id) * direction;
      });
    const size = Math.min(200, Math.max(1, Number(query.get("size") ?? 25) || 25));
    const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
    return ok(rows.slice((page - 1) * size, page * size).map(row), {
      pagination: {
        total: rows.length,
        page,
        size,
        total_pages: Math.max(1, Math.ceil(rows.length / size)),
      },
    });
  };

  const refund = (record: PaymentRecord, call: Call): Reply => {
    const { body } = call;
    if (record.status !== "succeeded" && record.status !== "partially_refunded") return refuse(409);
    const left = record.amount - refundedOf(record) - openOf(record);
    const asked = body.amount === undefined ? left : Number(body.amount);
    if (!Number.isInteger(asked) || asked <= 0 || asked > left) return refuse(400);
    // The same key with the same body answers the first result; with another body it is refused
    const fingerprint = JSON.stringify([record.id, body]);
    const slot = `${record.id}:${call.idempotencyKey ?? ""}`;
    if (call.idempotencyKey !== undefined) {
      const seen = keys.get(slot);
      if (seen !== undefined) return seen.fingerprint === fingerprint ? seen.reply : refuse(422);
    }
    // A provider that cannot be reached: nothing was recorded, nothing is kept for the key
    if (state.providerDown && record.flow !== "manual") return refuse(502);
    const outcome = record.flow === "manual" ? "succeeded" : state.refundOutcome;
    const made: RefundRecord = {
      id: nextRefund++,
      amount: asked,
      status: outcome,
      reason: typeof body.reason === "string" && body.reason !== "" ? body.reason : null,
      createdBy: "sam.super@example.com",
      failure: outcome === "failed" ? "provider_declined" : null,
      createdAt: Date.now(),
    };
    record.refunds.push(made);
    reconcile(record);
    const reply = ok({ payment: row(record), refund: refundWire(record, made) });
    if (call.idempotencyKey !== undefined) keys.set(slot, { fingerprint, reply });
    return reply;
  };

  const resolve = (record: PaymentRecord, refundId: number, call: Call): Reply => {
    const found = record.refunds.find((item) => item.id === refundId);
    if (found === undefined) return refuse(404);
    if (found.status !== "pending" && found.status !== "unknown") return refuse(409);
    const status = call.body.status;
    if (status !== "succeeded" && status !== "failed") return refuse(400, "status");
    found.status = status;
    found.failure = status === "failed" ? "resolved_by_admin" : null;
    reconcile(record);
    return ok({ payment: row(record), refund: refundWire(record, found) });
  };

  /** Approve or reject a transfer that waits: the decision is the platform's, the customer reads the reason. */
  const decide = (record: PaymentRecord, approve: boolean, call: Call): Reply => {
    if (record.flow !== "manual") return refuse(400);
    if (record.status !== "pending") return refuse(409);
    const reason = typeof call.body.reason === "string" ? call.body.reason.trim() : "";
    if (!approve && reason === "") return refuse(400, "reason");
    for (const proof of record.proofs) {
      proof.status = approve ? "approved" : "rejected";
      proof.review_note = approve
        ? typeof call.body.note === "string"
          ? call.body.note
          : null
        : reason;
    }
    if (approve) context.settle(record, "succeeded");
    else context.settle(record, "failed", `rejected: ${reason}`);
    return ok({ payment: row(record) });
  };

  return {
    reset: (): void => {
      state.refundOutcome = "succeeded";
      state.providerDown = false;
      nextRefund = 1;
      keys.clear();
    },
    control: (body: Record<string, unknown>) => {
      if (["succeeded", "pending", "unknown", "failed"].includes(String(body.refundOutcome)))
        state.refundOutcome = body.refundOutcome as RefundOutcome;
      if (typeof body.providerDown === "boolean") state.providerDown = body.providerDown;
      return { refundState: { ...state } };
    },
    /** What was refunded so far, for the wire of a payment. */
    refundedOf,
    /** `/payments*` of the platform: `allow` says whether the person holds a permission. */
    route: (call: Call, allow: (permission: string) => boolean, on: boolean): Reply | null => {
      const found =
        /^\/payments(?:\/(\d+)(?:\/(approve|reject|refund|receipt|receipt\/pdf|proofs\/(\d+)\/file|refunds\/(\d+)\/resolve))?)?$/.exec(
          call.path,
        );
      if (found === null) return null;
      if (!on) return refuse(404);
      const { method } = call;
      if (found[1] === undefined)
        return method === "GET" ? (allow("payment.get_all") ? list(call) : refuse(403)) : null;
      const record = context.records().find((item) => item.id === Number(found[1]));
      const action = found[2];
      const reads = allow("payment.get_by_id");
      if (action === undefined) {
        if (method !== "GET") return null;
        if (!reads) return refuse(403);
        return record === undefined ? refuse(404) : ok(detail(record));
      }
      if (method === "GET") {
        if (!reads) return refuse(403);
        if (record === undefined) return refuse(404);
        if (action === "receipt" || action === "receipt/pdf") {
          const receipt = context.extras.receiptOfPayment(record.id);
          if (receipt === undefined) return refuse(404);
          if (action === "receipt") return ok(receipt.json);
          return {
            status: 200,
            body: null,
            raw: {
              type: "application/pdf",
              bytes: receipt.pdf,
              disposition: `attachment; filename="${receipt.number}.pdf"`,
            },
          };
        }
        if (found[3] !== undefined) {
          const proof = record.proofs.find((item) => item.id === Number(found[3]));
          if (proof === undefined) return refuse(404);
          return {
            status: 200,
            body: null,
            raw: {
              type: proof.content_type,
              bytes: proof.content_type === "application/pdf" ? PDF : PNG,
            },
          };
        }
        return null;
      }
      if (method !== "POST") return null;
      if (!allow("payment.update")) return refuse(403);
      if (record === undefined) return refuse(404);
      if (action === "approve") return decide(record, true, call);
      if (action === "reject") return decide(record, false, call);
      if (action === "refund") return refund(record, call);
      if (found[4] !== undefined) return resolve(record, Number(found[4]), call);
      return null;
    },
  };
}
