import type { Call, Reply } from "./platform";

/**
 * The business metrics of the mock backend (`GET /subscriptions/metrics`), answered as the real one does: amounts by currency
 * in minor units (two currencies, never added), `churned_by_reason` with its eleven keys adding up to `churned`, rates that are
 * `null` when there is no base, and the last 12 months. The numbers follow the range asked for (so a test can tell a range from
 * another) and `mrr_past_due=exclude` takes the subscriptions in grace days out of the MRR. Without `subscription.metrics_read`
 * the answer is 403, like for a person who acts inside a company. `/__metrics` empties it. Test-only.
 */

const DAY = 86_400_000;
const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY metrics rule",
});
const bad = (field: string): Reply => ({
  status: 400,
  body: envelope(400, "Bad Request", { field }),
});

const REASONS = [
  "too_expensive",
  "missing_features",
  "not_using",
  "switching",
  "other",
  "organization_closed",
  "admin",
  "provider_canceled",
  "unknown",
  "expired_unpaid",
  "expired",
] as const;

const day = (text: string | null): number | null => {
  if (text === null || !/^\d{4}-\d{2}-\d{2}/.test(text)) return null;
  const time = Date.parse(text.length === 10 ? `${text}T00:00:00Z` : text);
  return Number.isNaN(time) ? null : time;
};

export function createMetricsMock() {
  /** `paidSeats`: the seats of the subscriptions paid per person; with none, no screen speaks about seats. */
  const state = { empty: false, paidSeats: 0 };
  return {
    reset: () => {
      state.empty = false;
      state.paidSeats = 0;
    },
    control: (body: Record<string, unknown>) => {
      if (typeof body.empty === "boolean") state.empty = body.empty;
      if (typeof body.paidSeats === "number") state.paidSeats = body.paidSeats;
      return { ...state };
    },
    route: (call: Call, holds: (permission: string) => boolean): Reply | null => {
      if (call.method !== "GET" || call.path !== "/subscriptions/metrics") return null;
      if (!holds("subscription.metrics_read"))
        return { status: 403, body: envelope(403, "Forbidden", null) };
      const past = call.query.get("mrr_past_due") ?? "include";
      if (past !== "include" && past !== "exclude") return bad("mrr_past_due");
      const now = Date.now();
      const rawTo = call.query.get("to");
      const rawFrom = call.query.get("from");
      const toTime = rawTo === null ? now : day(rawTo);
      const fromTime = rawFrom === null ? (toTime ?? now) - 30 * DAY : day(rawFrom);
      if (toTime === null) return bad("to");
      if (fromTime === null) return bad("from");
      // A date alone is the whole day in UTC: `to` is excluded, so the end is the start of the next day
      const end = rawTo !== null && rawTo.length === 10 ? toTime + DAY : toTime;
      const days = Math.round((end - fromTime) / DAY);
      if (days <= 0 || days > 366) return bad(days <= 0 ? "from" : "to");

      const empty = state.empty;
      const count = (value: number) => (empty ? 0 : value);
      const trialsStarted = count(Math.max(1, Math.round(days / 5)));
      const trialsConverted = count(Math.round(days / 10));
      const churned = count(Math.round(days / 8));
      const activeAtStart = count(20);
      const byReason = Object.fromEntries(REASONS.map((reason) => [reason, 0]));
      for (let index = 0; index < churned; index += 1) {
        const reason = REASONS[index % REASONS.length] ?? "unknown";
        byReason[reason] = (byReason[reason] ?? 0) + 1;
      }
      const usd = past === "exclude" ? 11_000 : 12_500;
      const mrr = empty ? {} : { USD: usd, CRC: 450_000 };
      const months = Array.from({ length: 12 }, (_, index) => {
        const date = new Date(
          Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() - (11 - index), 1),
        );
        return {
          month: date.toISOString().slice(0, 7),
          new: count(index + 1),
          churned: count(index % 4),
          revenue: empty ? {} : { USD: (index + 1) * 1000, CRC: (index + 1) * 30_000 },
        };
      });
      return {
        status: 200,
        body: envelope(200, "Success", {
          generated_at: new Date(now).toISOString(),
          tenancy: "single",
          counted_by: "user",
          range: { from: new Date(fromTime).toISOString(), to: new Date(end).toISOString() },
          mrr_past_due: past,
          mrr,
          arr: Object.fromEntries(
            Object.entries(mrr).map(([currency, minor]) => [currency, minor * 12]),
          ),
          counts: {
            active: count(12),
            trialing: count(3),
            past_due: count(2),
            cancel_scheduled: count(1),
            paused: count(1),
          },
          complimentary_active: count(2),
          paid_seats: count(state.paidSeats),
          plans: empty
            ? []
            : [
                {
                  plan_code: "pro",
                  plan_name: "Pro",
                  subscribers: 8,
                  paid_seats: 0,
                  mrr: { USD: usd - 4500, CRC: 450_000 },
                },
                {
                  plan_code: "agency",
                  plan_name: "Agency",
                  subscribers: 4,
                  paid_seats: state.paidSeats,
                  mrr: { USD: 4500 },
                },
                { plan_code: "old", plan_name: null, subscribers: 1, paid_seats: 0, mrr: {} },
              ],
          new_subscriptions: count(Math.round(days / 6)),
          trials_started: trialsStarted,
          trials_converted: trialsConverted,
          conversion_rate: empty
            ? null
            : Math.round((trialsConverted / trialsStarted) * 10_000) / 10_000,
          churned,
          churned_by_reason: byReason,
          active_at_start: activeAtStart,
          churn_rate: empty ? null : Math.round((churned / activeAtStart) * 10_000) / 10_000,
          revenue: empty ? {} : { USD: days * 100, CRC: days * 3000 },
          series: months,
        }),
      };
    },
  };
}
