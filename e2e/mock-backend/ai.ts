import type { Call, Reply } from "./platform";
import { USERS, type MockUser } from "./users";

/**
 * The AI of the mock backend (phase 3), answered as the real one does: the monthly caps of a company
 * (`GET`/`PUT /me/credits/caps`), the levels of AI (`GET /ai/tiers`) and the automatic payment of the credits
 * (`GET`/`PUT`/`DELETE /me/credits/auto-pay`). The module is off until `/__ai` turns it on, so the other suites see
 * nothing of it. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY ai rule",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, reason: string | null, field?: string): Reply => ({
  status,
  body: envelope(
    status,
    status === 403 ? "Forbidden" : status === 409 ? "Conflict" : "Bad Request",
    reason === null ? (field === undefined ? null : { field }) : { reason },
  ),
});

/** The roles of the companies of the mock, as `GET /me/credits/caps` lists them (only the ones below the viewer). */
const ROLES = [
  { code: "manager", name: "Manager", level: 50 },
  { code: "support", name: "Support", level: 30 },
  { code: "member", name: "Member", level: 20 },
];

interface Caps {
  wallet: number | null;
  roles: Map<string, number | null>;
  people: Map<string, number>;
}

interface AutoPay {
  mode: "top_up" | "overage";
  packId: number;
  threshold: number;
  maxPerMonth: number;
  overageLimit: number;
}

/** Who asks: the account, the company entered, the level of their role there and what they hold. */
export interface AiWho {
  user: MockUser;
  organizationId: string | null;
  level: number;
  can: (permission: string) => boolean;
  /** The role of a member of the company entered, or `null` when the email is not one. */
  roleOf: (email: string) => string | null;
}

const isCount = (value: unknown, min: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= 2_147_483_647;

export function createAiMock() {
  let on = false;
  let card = true;
  let overagePlanMax = 0;
  const caps = new Map<string, Caps>();
  const autoPay = new Map<string, AutoPay>();

  const reset = () => {
    on = false;
    card = true;
    overagePlanMax = 0;
    caps.clear();
    autoPay.clear();
  };

  const capsOf = (key: string): Caps => {
    let found = caps.get(key);
    if (found === undefined) {
      found = { wallet: null, roles: new Map(), people: new Map() };
      caps.set(key, found);
    }
    return found;
  };

  const month = () => {
    const now = new Date();
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return {
      month: `${String(now.getUTCFullYear())}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`,
      resets_at: next.toISOString(),
    };
  };

  const capsView = (who: AiWho) => {
    const key = who.organizationId ?? `user:${who.user.email}`;
    const state = capsOf(key);
    const manager = who.organizationId !== null && who.can("organization.billing");
    const below = ROLES.filter((role) => role.level < who.level);
    return {
      enabled: true,
      ...month(),
      mine: { limit: null, source: null, used: 0 },
      wallet: manager ? { limit: state.wallet, used: 0 } : null,
      roles: manager
        ? below.map((role) => ({ ...role, monthly_credits: state.roles.get(role.code) ?? null }))
        : null,
      people: manager
        ? [...state.people.entries()].map(([email, credits]) => {
            const account = USERS.find((user) => user.email === email);
            return {
              user_id: email,
              name: account?.name ?? "",
              email,
              role_code: who.roleOf(email) ?? "",
              monthly_credits: credits,
              used: 0,
            };
          })
        : null,
    };
  };

  const setCap = (who: AiWho, body: Record<string, unknown>): Reply => {
    if (who.organizationId === null || !who.can("organization.billing")) return refuse(403, null);
    const credits = body.monthly_credits;
    if (credits !== null && !isCount(credits, 0)) return refuse(400, null, "monthly_credits");
    const state = capsOf(who.organizationId);
    const below = (code: string | null) =>
      ROLES.some((role) => role.code === code && role.level < who.level);
    if (body.scope === "wallet") state.wallet = credits;
    else if (body.scope === "role") {
      if (typeof body.subject !== "string" || !below(body.subject)) return refuse(403, null);
      state.roles.set(body.subject, credits);
    } else if (body.scope === "user") {
      if (typeof body.subject !== "string" || !below(who.roleOf(body.subject)))
        return refuse(403, null);
      if (credits === null) state.people.delete(body.subject);
      else state.people.set(body.subject, credits);
    } else return refuse(400, null, "scope");
    return ok(capsView(who));
  };

  const autoPayView = (key: string) => {
    const setting = autoPay.get(key);
    return {
      setting:
        setting === undefined
          ? null
          : {
              mode: setting.mode,
              is_active: true,
              pack_id: setting.packId,
              threshold: setting.threshold,
              max_per_month: setting.maxPerMonth,
              overage_limit: setting.overageLimit,
              owed: 0,
              charges_this_month: 0,
              charging: false,
              paused: false,
              paused_at: null,
              pause_reason: null,
            },
      options: {
        top_up: { available: true, max_per_month: 10 },
        overage: { available: overagePlanMax > 0, plan_max: overagePlanMax, max_loss_usd: 0 },
        card: card ? { provider: "stripe", brand: "visa", last4: "4242", chargeable: true } : null,
      },
    };
  };

  const setAutoPay = (key: string, body: Record<string, unknown>): Reply => {
    if (!card) return refuse(409, "no_payment_method");
    if (!isCount(body.pack_id, 1)) return refuse(400, null, "pack_id");
    if (body.mode === "top_up") {
      if (!isCount(body.threshold, 1)) return refuse(400, null, "threshold");
      if (!isCount(body.max_per_month, 1) || body.max_per_month > 10)
        return refuse(400, null, "max_per_month");
      autoPay.set(key, {
        mode: "top_up",
        packId: body.pack_id,
        threshold: body.threshold,
        maxPerMonth: body.max_per_month,
        overageLimit: 0,
      });
    } else if (body.mode === "overage") {
      if (overagePlanMax <= 0) return refuse(409, "auto_pay_unavailable");
      if (!isCount(body.overage_limit, 1) || body.overage_limit > overagePlanMax)
        return refuse(400, null, "overage_limit");
      autoPay.set(key, {
        mode: "overage",
        packId: body.pack_id,
        threshold: 0,
        maxPerMonth: 0,
        overageLimit: body.overage_limit,
      });
    } else return refuse(400, null, "mode");
    return ok(autoPayView(key));
  };

  const route = (call: Call, who: AiWho): Reply | null => {
    if (!on) return null;
    const { method, path, body } = call;
    if (path === "/me/credits/caps") {
      if (method === "GET") return ok(capsView(who));
      if (method === "PUT") return setCap(who, body);
    }
    if (method === "GET" && path === "/ai/tiers")
      return ok({
        plan: "free",
        tiers: [
          { tier: "standard", available: true, reason: null },
          { tier: "advanced", available: false, reason: "not_in_plan" },
        ],
      });
    if (path === "/me/credits/auto-pay") {
      const key = who.organizationId ?? `user:${who.user.email}`;
      if (who.organizationId !== null && !who.can("organization.billing")) return refuse(403, null);
      if (method === "GET") return ok(autoPayView(key));
      if (method === "PUT") return setAutoPay(key, body);
      if (method === "DELETE") {
        autoPay.delete(key);
        return ok(autoPayView(key));
      }
    }
    return null;
  };

  /** `/__ai`: `on` turns the module on; `card` false leaves the payer without a card; `overage` is the plan maximum. */
  const control = (body: Record<string, unknown>) => {
    if (typeof body.on === "boolean") on = body.on;
    if (typeof body.card === "boolean") card = body.card;
    if (typeof body.overage === "number") overagePlanMax = body.overage;
    return { on, card, overage: overagePlanMax };
  };

  return { reset, route, control, isOn: () => on };
}
