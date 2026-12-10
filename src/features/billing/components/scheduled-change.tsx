import { useFormatter, useTranslations } from "next-intl";
import type { ScheduledChangeView } from "../subscription-rules";
import { UndoChangeButton } from "./subscription-actions";

/**
 * What waits for the end of the period (a smaller plan, or fewer seats of the same one), with the button that undoes it.
 */
export function ScheduledChange({
  change,
  seatsOnly,
  canManage,
}: {
  change: ScheduledChangeView;
  seatsOnly: boolean;
  canManage: boolean;
}) {
  const t = useTranslations("billing.subscription.scheduled");
  const seats = useTranslations("billing.seats");
  const format = useFormatter();
  const date = format.dateTime(new Date(change.appliesAt), { dateStyle: "long" });
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-2 px-3.5 py-3 text-sm"
      data-testid="subscription-scheduled"
    >
      <span>
        {change.quantity === null
          ? t("text", { plan: change.planName, date })
          : seatsOnly
            ? seats("scheduled", { seats: change.quantity, date })
            : seats("scheduledPlan", { plan: change.planName, seats: change.quantity, date })}
      </span>
      {canManage ? <UndoChangeButton seats={seatsOnly} /> : null}
    </div>
  );
}
