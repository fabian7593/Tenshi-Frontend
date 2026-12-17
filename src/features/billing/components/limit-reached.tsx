import { useFormatter, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { Button, InlineAlert } from "@/components/ui";
import type { QuotaNotice } from "../quota";
import { useMetricName } from "./use-metric-name";

/**
 * "You reached a limit of your plan." One component for the places that say it: the usage page (a bar at 100 %), and
 * any screen whose call came back with a quota error from the backend. A `402` (a better plan exists) offers "Change
 * plan", or "Change seats" when the plan is paid per person and it is people that do not fit; a `429` (no better plan) only says to wait for the count to start again, with the date when it is known.
 */
export function LimitReached({
  notice,
  resetsAt = null,
  canChange,
}: {
  notice: QuotaNotice;
  /** When the count starts again (ISO), if the page knows it. */
  resetsAt?: string | null;
  /** The person may change the plan; otherwise the notice sends them to the owner or an admin. */
  canChange: boolean;
}) {
  const t = useTranslations("billing.limit");
  const format = useFormatter();
  const metricName = useMetricName();
  const seats = useTranslations("billing.seats");
  const date =
    resetsAt === null ? null : format.dateTime(new Date(resetsAt), { dateStyle: "long" });

  if (notice.kind === "seats") {
    return (
      <InlineAlert tone="warning">
        <div
          className="flex flex-col items-start gap-2"
          data-testid="limit-reached"
          data-kind="seats"
        >
          <p className="m-0 font-semibold">{t("seatsTitle")}</p>
          <p className="m-0">{t("seats")}</p>
          {canChange ? (
            <Button asChild size="sm" variant="primary">
              <Link href="/billing">{seats("change")}</Link>
            </Button>
          ) : (
            <p className="m-0 text-[13px] text-muted">{seats("offer.ask")}</p>
          )}
        </div>
      </InlineAlert>
    );
  }
  const name = notice.metric === null ? null : metricName(notice.metric);
  if (notice.kind === "upgrade") {
    return (
      <InlineAlert tone="danger">
        <div
          className="flex flex-col items-start gap-2"
          data-testid="limit-reached"
          data-kind="upgrade"
        >
          <p className="m-0 font-semibold">{t("upgradeTitle")}</p>
          <p className="m-0">{name === null ? t("upgradeAny") : t("upgrade", { name })}</p>
          {canChange ? (
            <Button asChild size="sm" variant="primary">
              <Link href="/billing/plans">{t("change")}</Link>
            </Button>
          ) : (
            <p className="m-0 text-[13px] text-muted">{t("askOwner")}</p>
          )}
        </div>
      </InlineAlert>
    );
  }
  const text =
    date === null
      ? name === null
        ? t("waitAny")
        : t("wait", { name })
      : name === null
        ? t("waitAnyUntil", { date })
        : t("waitUntil", { name, date });
  return (
    <InlineAlert tone="warning">
      <div className="flex flex-col gap-2" data-testid="limit-reached" data-kind="wait">
        <p className="m-0 font-semibold">{t("waitTitle")}</p>
        <p className="m-0">{text}</p>
      </div>
    </InlineAlert>
  );
}
