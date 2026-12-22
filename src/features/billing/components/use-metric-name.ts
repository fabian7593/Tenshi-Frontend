import { useTranslations } from "next-intl";
import { humanize, metricBase, type LimitPeriod } from "../plan-rules";

/**
 * The words of a metric of the plan ("exports_per_month" is "exports"): the text of the messages when the SaaS wrote
 * one under `billing.card.metrics`, else the name of the metric made readable. Used by the cards, the usage bars and
 * the notice of a limit that was reached.
 */
export function useMetricName(): (
  metric: string,
  period?: LimitPeriod,
  /** The name the backend sent (what a module of the app declares). */
  name?: string,
) => string {
  const t = useTranslations("billing.card");
  return (metric, period, name) => {
    const key = `metrics.${metric}`;
    if (t.has(key)) return t(key);
    if (name !== undefined) return name.charAt(0).toLowerCase() + name.slice(1);
    return humanize(period === undefined ? metric : metricBase(metric, period)).toLowerCase();
  };
}
