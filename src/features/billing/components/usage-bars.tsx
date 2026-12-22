import { Gauge } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, EmptyState, Progress } from "@/components/ui";
import { levelOf, percentOf, reachedOf, type UsageLevel, type UsageMetric } from "../usage-rules";
import { LimitReached } from "./limit-reached";
import { useMetricName } from "./use-metric-name";

const TONE: Record<UsageLevel, "neutral" | "success" | "warning" | "danger"> = {
  unlimited: "neutral",
  ok: "success",
  warning: "warning",
  danger: "danger",
};

/**
 * One bar per metric of the plan: what is used of the limit, what is left and when the count starts again. A bar is calm
 * below 80 %, warns from 80 % and is in danger at 100 %; a metric with no limit says so and has no bar to fill. At 100 %
 * the page names the limit that was reached and offers "Change plan" to whoever may.
 */
export function UsageBars({
  metrics,
  canChange,
  perSeat = false,
}: {
  metrics: readonly UsageMetric[];
  canChange: boolean;
  /** The plan is paid per person: the way out of "no more people" is another seat. */
  perSeat?: boolean;
}) {
  const t = useTranslations("billing.usage");
  const format = useFormatter();
  const metricName = useMetricName();
  if (metrics.length === 0)
    return <EmptyState icon={Gauge} title={t("empty.title")} description={t("empty.body")} />;
  const reached = reachedOf(metrics);
  return (
    <div className="flex flex-col gap-5">
      {reached.map((metric) => (
        <LimitReached
          key={metric.metric}
          notice={
            perSeat && metric.metric === "members"
              ? { kind: "seats" }
              : { kind: "upgrade", metric: metric.metric }
          }
          resetsAt={metric.resetsAt}
          canChange={canChange}
        />
      ))}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {metrics.map((metric) => {
          const level = levelOf(metric);
          const percent = percentOf(metric);
          const name = metricName(metric.metric, metric.period, metric.name);
          return (
            <li
              key={metric.metric}
              data-testid="usage-metric"
              data-metric={metric.metric}
              data-level={level}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="m-0 font-display text-base font-semibold first-letter:uppercase">
                  {name}
                </h2>
                <Badge tone={TONE[level]}>{t(`level.${level}`)}</Badge>
              </div>
              {percent === null ? (
                <p className="m-0 text-sm text-muted">{t("unlimited")}</p>
              ) : (
                <Progress
                  label={t("bar", { name })}
                  value={percent}
                  tone={level === "danger" ? "danger" : level === "warning" ? "warning" : "success"}
                  showValue
                />
              )}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-muted">
                <span data-testid="usage-used">
                  {metric.limit === null
                    ? t("usedUnlimited", { used: format.number(metric.used) })
                    : t("used", {
                        used: format.number(metric.used),
                        limit: format.number(metric.limit),
                      })}
                </span>
                {metric.remaining === null ? null : (
                  <span>{t("remaining", { remaining: format.number(metric.remaining) })}</span>
                )}
                <span>
                  {metric.resetsAt === null
                    ? t("neverResets")
                    : t("resets", {
                        date: format.dateTime(new Date(metric.resetsAt), { dateStyle: "long" }),
                      })}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
