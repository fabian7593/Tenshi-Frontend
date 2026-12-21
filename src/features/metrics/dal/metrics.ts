import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { MetricsView } from "../rules";

/**
 * `GET /subscriptions/metrics` (permission `subscription.metrics_read`; with companies, the platform only: whoever acts inside
 * a company gets 403). The answer is read as the backend defines it; amounts are minor units BY CURRENCY.
 */

const money = z.record(z.string(), z.number().int());

const metricsWire = z.object({
  generated_at: z.string(),
  tenancy: z.enum(["single", "multi"]),
  counted_by: z.enum(["organization", "user"]),
  range: z.object({ from: z.string(), to: z.string() }),
  mrr_past_due: z.enum(["include", "exclude"]),
  mrr: money,
  arr: money,
  counts: z.object({
    active: z.number().int(),
    trialing: z.number().int(),
    past_due: z.number().int(),
    cancel_scheduled: z.number().int(),
    paused: z.number().int(),
  }),
  /** 2.1p.2: plans the platform gave; in no other number. */
  complimentary_active: z.number().int().default(0),
  /** 2.1r: the seats paid now, in total and by plan. */
  paid_seats: z.number().int().default(0),
  plans: z.array(
    z.object({
      plan_code: z.string(),
      plan_name: z.string().nullable(),
      subscribers: z.number().int(),
      paid_seats: z.number().int().default(0),
      mrr: money,
    }),
  ),
  new_subscriptions: z.number().int(),
  trials_started: z.number().int(),
  trials_converted: z.number().int(),
  conversion_rate: z.number().nullable(),
  churned: z.number().int(),
  churned_by_reason: z.record(z.string(), z.number().int()),
  active_at_start: z.number().int(),
  churn_rate: z.number().nullable(),
  revenue: money,
  series: z.array(
    z.object({
      month: z.string(),
      new: z.number().int(),
      churned: z.number().int(),
      revenue: money,
    }),
  ),
});

export function toMetrics(wire: z.infer<typeof metricsWire>): MetricsView {
  return {
    generatedAt: wire.generated_at,
    tenancy: wire.tenancy,
    countedBy: wire.counted_by,
    range: wire.range,
    mrrPastDue: wire.mrr_past_due,
    mrr: wire.mrr,
    arr: wire.arr,
    counts: {
      active: wire.counts.active,
      trialing: wire.counts.trialing,
      pastDue: wire.counts.past_due,
      cancelScheduled: wire.counts.cancel_scheduled,
      paused: wire.counts.paused,
    },
    complimentaryActive: wire.complimentary_active,
    paidSeats: wire.paid_seats,
    plans: wire.plans.map((plan) => ({
      planCode: plan.plan_code,
      planName: plan.plan_name,
      subscribers: plan.subscribers,
      paidSeats: plan.paid_seats,
      mrr: plan.mrr,
    })),
    newSubscriptions: wire.new_subscriptions,
    trialsStarted: wire.trials_started,
    trialsConverted: wire.trials_converted,
    conversionRate: wire.conversion_rate,
    churned: wire.churned,
    churnedByReason: wire.churned_by_reason,
    activeAtStart: wire.active_at_start,
    churnRate: wire.churn_rate,
    revenue: wire.revenue,
    series: wire.series,
  };
}

export async function getMetrics(
  session: SessionData,
  query: Record<string, string>,
): Promise<Result<MetricsView, ApiError>> {
  const result = await tenshi().request({
    path: "/subscriptions/metrics",
    accessToken: session.at,
    // In the language of who reads: the backend names the plans in it
    headers: await languageHeader(),
    query,
    schema: envelope(metricsWire),
  });
  return result.ok ? ok(toMetrics(result.value.data)) : result;
}
