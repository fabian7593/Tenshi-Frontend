import { E2E } from "../env";
import { ok, refuse } from "./companies";
import type { Call, Reply } from "./platform";

/**
 * The saved payment methods of a payer (`/me/payment_methods`, backend 2.1x): one principal, at most one backup, and the
 * rule that the principal of a subscription that renews by itself stays until another is the principal. Adding one sends
 * the person straight back to the web, as a provider's page would after saving the card.
 */

interface Method {
  id: number;
  provider: string;
  type: "card" | "wallet";
  brand: string;
  last4: string | null;
  exp_month: number | null;
  exp_year: number | null;
  wallet: string | null;
  role: "principal" | "backup" | null;
  created_date: string;
  pending: boolean;
}

const SAMPLE = [
  { brand: "mastercard", last4: "4444", wallet: null },
  { brand: "visa", last4: "1881", wallet: "google_pay" },
  { brand: "amex", last4: "0005", wallet: null },
];

export function createPaymentMethodsMock() {
  let nextId = 1;
  let byOwner = new Map<string, Method[]>();
  let renews = false;
  /** The provider answers a card this owner already has (the backend closes the new row and answers the saved one). */
  let same = false;
  let providers = ["fake"];
  const listOf = (owner: string): Method[] => {
    let list = byOwner.get(owner);
    if (list === undefined) {
      list = [];
      byOwner.set(owner, list);
    }
    return list;
  };
  const now = new Date();
  const wire = (method: Method) => {
    const rest: Partial<Method> = { ...method };
    delete rest.pending;
    const end =
      method.exp_year === null || method.exp_month === null
        ? null
        : new Date(method.exp_year, method.exp_month, 1);
    return {
      ...rest,
      expired: end !== null && end <= now,
      expires_soon: end !== null && end > now && end.getTime() - now.getTime() < 30 * 86_400_000,
    };
  };
  const view = (owner: string) => ({
    methods: listOf(owner)
      .filter((method) => !method.pending)
      .map(wire),
    providers,
    renews_automatically: renews,
    renewal_provider: renews ? "fake" : null,
  });
  const add = (owner: string, input: Partial<Method>): Method => {
    const list = listOf(owner);
    const sample = SAMPLE[(nextId - 1) % SAMPLE.length] ?? SAMPLE[0];
    const method: Method = {
      id: nextId++,
      provider: "fake",
      type:
        (input.wallet !== undefined ? input.wallet : sample?.wallet) != null ? "wallet" : "card",
      brand: sample?.brand ?? "visa",
      last4: sample?.last4 ?? "4242",
      exp_month: 12,
      exp_year: now.getFullYear() + 3,
      wallet: sample?.wallet ?? null,
      role: null,
      created_date: new Date(Date.now() + nextId).toISOString(),
      pending: false,
      ...input,
    };
    list.push(method);
    if (
      !method.pending &&
      !list.some((item) => item.role === "principal" && !item.pending && item !== method)
    )
      method.role = "principal";
    return method;
  };
  return {
    reset: () => {
      nextId = 1;
      byOwner = new Map();
      renews = false;
      providers = ["fake"];
      same = false;
    },
    /** `/__methods`: \`owner\` with \`methods\` (seeded as saved), \`renews\` (an automatic renewal), \`providers\`, \`same\` (the same card again). */
    control: (body: Record<string, unknown>) => {
      if (typeof body.renews === "boolean") renews = body.renews;
      if (typeof body.same === "boolean") same = body.same;
      if (Array.isArray(body.providers))
        providers = body.providers.filter((item) => typeof item === "string");
      if (typeof body.owner === "string" && Array.isArray(body.methods)) {
        byOwner.set(body.owner, []);
        for (const item of body.methods as Partial<Method>[]) add(body.owner, item);
      }
      return { renews, providers };
    },
    route: (call: Call, owner: string): Reply | null => {
      const { method, path } = call;
      if (method === "GET" && path === "/me/payment_methods") return ok(view(owner));
      if (method === "POST" && path === "/me/payment_methods") {
        if (call.idempotencyKey === undefined || call.idempotencyKey === "")
          return refuse(400, "idempotency_key_required");
        if (typeof call.body.provider !== "string" || !providers.includes(call.body.provider))
          return refuse(400, "provider_unavailable");
        const pending = add(owner, { pending: true, role: null });
        return ok({
          id: pending.id,
          next_action: {
            type: "redirect",
            // As the fake provider of the backend: the way back carries the token of the saved card
            url: `${E2E.webOrigin}/billing/payment-methods?added=${String(pending.id)}&token=tok_e2e_${String(pending.id)}`,
          },
        });
      }
      const match = /^\/me\/payment_methods\/(\d+)(\/confirm)?$/.exec(path);
      if (match === null) return null;
      const list = listOf(owner);
      const found = list.find((item) => item.id === Number(match[1]));
      if (found === undefined) return refuse(404, "not_found");
      if (method === "POST" && match[2] === "/confirm") {
        if (found.pending) {
          // As the backend: without the token of the way back the person has not finished at the provider
          const back = call.body.return as Record<string, unknown> | undefined;
          if (typeof back?.token !== "string" || back.token === "") return refuse(409, "pending");
          const saved = list.find((item) => !item.pending && item !== found);
          if (same && saved !== undefined) {
            list.splice(list.indexOf(found), 1);
            return ok(wire(saved));
          }
          found.pending = false;
          if (!list.some((item) => item.role === "principal" && !item.pending && item !== found))
            found.role = "principal";
        }
        return ok(wire(found));
      }
      if (found.pending) return refuse(404, "not_found");
      if (method === "PATCH" && match[2] === undefined) {
        const role = call.body.role;
        if (role !== "principal" && role !== "backup" && role !== null)
          return refuse(400, "invalid_role");
        if (role === "principal") {
          for (const item of list) if (item.role === "principal") item.role = null;
          if (found.role === "backup") found.role = null;
          found.role = "principal";
        } else if (role === "backup") {
          if (found.role === "principal") return refuse(409, "principal_cannot_be_backup");
          for (const item of list) if (item.role === "backup") item.role = null;
          found.role = "backup";
        } else {
          if (found.role === "principal") return refuse(409, "principal_in_use");
          found.role = null;
        }
        return ok(view(owner));
      }
      if (method === "DELETE" && match[2] === undefined) {
        const saved = list.filter((item) => !item.pending);
        if (found.role === "principal" && renews)
          return refuse(409, saved.length <= 1 ? "last_method_in_use" : "principal_in_use");
        byOwner.set(
          owner,
          list.filter((item) => item !== found),
        );
        return { status: 204, body: null };
      }
      return null;
    },
  };
}
