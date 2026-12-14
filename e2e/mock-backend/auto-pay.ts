import type { Call, Reply } from "./platform";
import type { MockUser } from "./users";

/**
 * What a wallet does by itself when the credits run out (backend 3.1.3), answered as the real one does:
 * `GET`/`PUT`/`DELETE /me/credits/auto-pay` and `POST /me/credits/auto-pay/retry`. The top-up is offered as the
 * platform ships it (at most 10 purchases a month); the overage only once a test gives the plan a most (`overage`);
 * both need the principal card (`card`); `paused` makes the last charge fail. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY auto-pay rule",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, reason: string | null, field?: string): Reply => ({
  status,
  body: envelope(
    status,
    status === 402
      ? "Payment Required"
      : status === 403
        ? "Forbidden"
        : status === 404
          ? "Not Found"
          : status === 409
            ? "Conflict"
            : "Bad Request",
    reason === null ? (field === undefined ? null : { field }) : { reason },
  ),
});

const TOP_UP_MAX = 10;

interface Setting {
  mode: "top_up" | "overage";
  active: boolean;
  packId: number;
  threshold: number;
  maxPerMonth: number;
  overageLimit: number;
  paused: boolean;
}

/** Who asks: the account, the company entered and what they hold there. */
export interface AutoPayWho {
  user: MockUser;
  organizationId: string | null;
  can: (permission: string) => boolean;
}

const isCount = (value: unknown, min: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= 2_147_483_647;

export function createAutoPayMock() {
  let card = true;
  let overagePlanMax = 0;
  let failNext = false;
  const settings = new Map<string, Setting>();

  const reset = () => {
    card = true;
    overagePlanMax = 0;
    failNext = false;
    settings.clear();
  };

  const view = (key: string) => {
    const setting = settings.get(key);
    return {
      setting:
        setting === undefined
          ? null
          : {
              mode: setting.mode,
              is_active: setting.active,
              pack_id: setting.packId,
              threshold: setting.threshold,
              max_per_month: setting.maxPerMonth,
              overage_limit: setting.overageLimit,
              owed: 0,
              charges_this_month: 0,
              charging: false,
              paused: setting.paused,
              paused_at: setting.paused ? "2026-12-13T10:00:00.000Z" : null,
              pause_reason: setting.paused ? "payment_failed" : null,
              max_loss_usd: 0,
            },
      options: {
        top_up: { available: true, max_per_month: TOP_UP_MAX },
        overage: { available: overagePlanMax > 0, plan_max: overagePlanMax, max_loss_usd: 0 },
        card: card ? { provider: "stripe", brand: "visa", last4: "4242", chargeable: true } : null,
      },
    };
  };

  const choose = (key: string, body: Record<string, unknown>): Reply => {
    if (!card) return refuse(409, "no_payment_method");
    if (!isCount(body.pack_id, 1)) return refuse(400, null, "pack_id");
    if (body.mode === "top_up") {
      if (!isCount(body.threshold, 1)) return refuse(400, null, "threshold");
      if (!isCount(body.max_per_month, 1) || body.max_per_month > TOP_UP_MAX)
        return refuse(400, null, "max_per_month");
      settings.set(key, {
        mode: "top_up",
        active: true,
        packId: body.pack_id,
        threshold: body.threshold,
        maxPerMonth: body.max_per_month,
        overageLimit: 0,
        paused: false,
      });
    } else if (body.mode === "overage") {
      if (overagePlanMax <= 0) return refuse(409, "auto_pay_unavailable");
      if (!isCount(body.overage_limit, 1) || body.overage_limit > overagePlanMax)
        return refuse(400, null, "overage_limit");
      settings.set(key, {
        mode: "overage",
        active: true,
        packId: body.pack_id,
        threshold: 0,
        maxPerMonth: 0,
        overageLimit: body.overage_limit,
        paused: false,
      });
    } else return refuse(400, null, "mode");
    return ok(view(key));
  };

  /** Answers only while the wallets are on (`creditsOn`), as the module `credits` does. */
  const route = (call: Call, who: AutoPayWho, creditsOn: boolean): Reply | null => {
    const { method, path, body } = call;
    if (!creditsOn || !path.startsWith("/me/credits/auto-pay")) return null;
    if (who.organizationId !== null && !who.can("organization.billing")) return refuse(403, null);
    const key = who.organizationId ?? `user:${who.user.email}`;
    if (path === "/me/credits/auto-pay") {
      if (method === "GET") return ok(view(key));
      if (method === "PUT") return choose(key, body);
      if (method === "DELETE") {
        const setting = settings.get(key);
        if (setting !== undefined) setting.active = false;
        return ok(view(key));
      }
    }
    if (method === "POST" && path === "/me/credits/auto-pay/retry") {
      const setting = settings.get(key);
      if (setting?.paused !== true) return refuse(404, null);
      if (failNext) return refuse(402, "payment_failed");
      setting.paused = false;
      return ok({ payment: { id: 1, status: "succeeded" } });
    }
    return null;
  };

  /**
   * `/__auto-pay`: `card` false leaves the payer without a principal card, `overage` is the most the plan lends,
   * `pause` (an owner key) pauses its choice as a failed charge does, `fail` makes the next retry fail too.
   */
  const control = (body: Record<string, unknown>) => {
    if (typeof body.card === "boolean") card = body.card;
    if (typeof body.overage === "number") overagePlanMax = body.overage;
    if (typeof body.fail === "boolean") failNext = body.fail;
    if (typeof body.pause === "string") {
      const setting = settings.get(body.pause);
      if (setting !== undefined) setting.paused = true;
    }
    return { card, overage: overagePlanMax };
  };

  return { reset, route, control };
}
