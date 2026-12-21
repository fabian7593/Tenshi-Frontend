import { useFormatter, useLocale, useTranslations } from "next-intl";
import { formatMoney } from "../money";
import type { ScheduledChangeView } from "../subscription-rules";
import { UndoChangeButton } from "./subscription-actions";

/**
 * What waits for the end of the period (a smaller plan, the same plan at another price, or fewer seats of the same one), with
 * the button that undoes it.
 */
export function ScheduledChange({
  change,
  seatsOnly,
  samePlan = false,
  canManage,
}: {
  change: ScheduledChangeView;
  seatsOnly: boolean;
  /** The plan stays and only its price changes (monthly to yearly): the words say what is paid from that day. */
  samePlan?: boolean;
  canManage: boolean;
}) {
  const t = useTranslations("billing.subscription.scheduled");
  const seats = useTranslations("billing.seats");
  const format = useFormatter();
  const locale = useLocale();
  const date = format.dateTime(new Date(change.appliesAt), { dateStyle: "long" });
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-2 px-3.5 py-3 text-sm"
      data-testid="subscription-scheduled"
    >
      <span>
        {change.quantity === null
          ? samePlan
            ? t("period", {
                plan: change.planName,
                date,
                amount: formatMoney(change.amount, change.currency, locale),
              })
            : t("text", { plan: change.planName, date })
          : seatsOnly
            ? seats("scheduled", { seats: change.quantity, date })
            : seats("scheduledPlan", { plan: change.planName, seats: change.quantity, date })}
      </span>
      {canManage ? <UndoChangeButton seats={seatsOnly} /> : null}
    </div>
  );
}
