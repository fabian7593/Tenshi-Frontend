import type { LimitPeriod } from "./plan-rules";

/**
 * The rules of the usage bars (specs/100-phase-2-saas.md, section 4.8). Pure. A bar is calm below 80 %, warns from
 * 80 % and is in danger at 100 %; a metric with no limit has no bar to fill.
 */

export interface UsageMetric {
  metric: string;
  /** The name a module of the app gave it, when it did. */
  name?: string;
  period: LimitPeriod;
  /** `null`: no limit. */
  limit: number | null;
  used: number;
  remaining: number | null;
  /** When the count starts again; `null` for a total that never resets. */
  resetsAt: string | null;
}

export const WARNING_AT = 80;
export const DANGER_AT = 100;

export type UsageLevel = "unlimited" | "ok" | "warning" | "danger";

/** How full the bar is, from 0 to 100 (a limit of 0 is full: the plan does not include it). */
export function percentOf(metric: Pick<UsageMetric, "limit" | "used">): number | null {
  if (metric.limit === null) return null;
  if (metric.limit <= 0) return 100;
  return Math.min(100, Math.floor((Math.max(0, metric.used) / metric.limit) * 100));
}

export function levelOf(metric: Pick<UsageMetric, "limit" | "used">): UsageLevel {
  const percent = percentOf(metric);
  if (percent === null) return "unlimited";
  if (percent >= DANGER_AT) return "danger";
  return percent >= WARNING_AT ? "warning" : "ok";
}

/** The worst level of a list: what the summary at the top of the page says. */
export function worstLevel(metrics: readonly UsageMetric[]): UsageLevel {
  const order: UsageLevel[] = ["unlimited", "ok", "warning", "danger"];
  return metrics.reduce<UsageLevel>(
    (worst, metric) =>
      order.indexOf(levelOf(metric)) > order.indexOf(worst) ? levelOf(metric) : worst,
    "unlimited",
  );
}

/** The metrics at their limit: the ones the page names in the "limit reached" notice. */
export const reachedOf = (metrics: readonly UsageMetric[]): UsageMetric[] =>
  metrics.filter((metric) => levelOf(metric) === "danger");
