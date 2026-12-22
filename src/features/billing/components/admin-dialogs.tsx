"use client";

import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ConfirmDialog, DatePicker, Dialog, Field } from "@/components/ui";
import { dayIn } from "@/lib/i18n/day";
import {
  cancelSubscriptionAtEndAction,
  changeGiftAction,
  endSubscriptionNowAction,
  extendSubscriptionAction,
} from "../actions/subscriptions-admin";
import {
  confirmTextOf,
  giftSeatsOf,
  lastDayOf,
  periodEndIssue,
  type SubscriptionRow,
} from "../admin-rules";
import {
  Failure,
  GiftSeats,
  PlanSelect,
  useAdminAction,
  whoOf,
  type AdminDialog,
  type PlanChoice,
} from "./admin-dialog-parts";
import { GiveDialog } from "./give-dialog";
import { useFieldHelp } from "./use-field-help";

export type { AdminDialog, PlanChoice } from "./admin-dialog-parts";

/** Another plan for a gift, or another number of people on the same one. Only what changed is sent. */
function ChangePlanDialog({
  row,
  plans,
  seatsOn,
  onClose,
}: {
  row: SubscriptionRow;
  plans: readonly PlanChoice[];
  seatsOn: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("billing.admin");
  const [plan, setPlan] = useState(row.planCode);
  const [people, setPeople] = useState(row.quantity === null ? "" : String(row.quantity));
  const { run, pending, failure } = useAdminAction(t("changeDialog.done"), onClose);
  const seats = giftSeatsOf(people);
  const otherPlan = plan !== row.planCode;
  const otherSeats = seats !== row.quantity;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("changeDialog.title")}
      description={t("changeDialog.body", { who: whoOf(row) })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancelLabel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={seats === "invalid" || (!otherPlan && !otherSeats)}
            onClick={() => {
              if (seats === "invalid") return;
              run(() =>
                changeGiftAction(row.id, {
                  ...(otherPlan ? { planCode: plan } : {}),
                  ...(otherSeats ? { seats } : {}),
                }),
              );
            }}
          >
            {t("changeDialog.confirm")}
          </Button>
        </>
      }
    >
      <PlanSelect plans={plans} value={plan} onChange={setPlan} label={t("giveDialog.plan")} />
      {seatsOn ? <GiftSeats value={people} onChange={setPeople} /> : null}
      <Failure text={failure} />
    </Dialog>
  );
}

function ExtendDialog({ row, onClose }: { row: SubscriptionRow; onClose: () => void }) {
  const t = useTranslations("billing.admin");
  const help = useFieldHelp("admin");
  const zone = useTimeZone() ?? "UTC";
  const [day, setDay] = useState(dayIn(lastDayOf(row) ?? row.currentPeriodEnd, zone));
  const { run, pending, failure } = useAdminAction(t("extendDialog.done"), onClose);
  const issue = periodEndIssue(day, new Date(), zone);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("extendDialog.title")}
      description={t("extendDialog.body", { who: whoOf(row) })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancelLabel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={issue !== null}
            onClick={() => {
              run(() => extendSubscriptionAction(row.id, day));
            }}
          >
            {t("extendDialog.confirm")}
          </Button>
        </>
      }
    >
      <Field
        label={t("extendDialog.day")}
        {...help("day", t("extendDialog.day"))}
        error={issue === null ? undefined : t(`errors.${issue}`)}
      >
        {(control) => (
          <DatePicker {...control} value={day} onValueChange={setDay} invalid={issue !== null} />
        )}
      </Field>
      <Failure text={failure} />
    </Dialog>
  );
}

/** The two confirmations: cancel at the end of the period, and end now (the name of who pays is typed first). */
function ConfirmChange({
  kind,
  row,
  onClose,
}: {
  kind: "cancel" | "end";
  row: SubscriptionRow;
  onClose: () => void;
}) {
  const t = useTranslations("billing.admin");
  const format = useFormatter();
  const key = kind === "cancel" ? "cancelDialog" : "endDialog";
  const { run, pending, failure } = useAdminAction(t(`${key}.done`), onClose);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(`${key}.title`)}
      description={t(`${key}.body`, {
        who: whoOf(row),
        date: format.dateTime(new Date(row.currentPeriodEnd), { dateStyle: "long" }),
      })}
      confirmLabel={t(`${key}.confirm`)}
      cancelLabel={t(`${key}.cancel`)}
      confirmVariant="danger"
      {...(kind === "end" ? { confirmText: confirmTextOf(row) } : {})}
      pending={pending}
      error={failure}
      onConfirm={() => {
        run(() =>
          kind === "cancel"
            ? cancelSubscriptionAtEndAction(row.id)
            : endSubscriptionNowAction(row.id),
        );
      }}
    />
  );
}

/** The dialog that is open (if any). The table and the card of a company share it, so both do the same things. */
export function AdminDialogs({
  dialog,
  plans,
  single,
  seatsOn,
  onClose,
}: {
  dialog: AdminDialog | null;
  plans: readonly PlanChoice[];
  single: boolean;
  /** The app counts the people of a company: a gift may say how many fit. */
  seatsOn: boolean;
  onClose: () => void;
}) {
  if (dialog === null) return null;
  switch (dialog.kind) {
    case "give":
      return (
        <GiveDialog
          fixed={dialog.target}
          plans={plans}
          single={single}
          seatsOn={seatsOn}
          onClose={onClose}
        />
      );
    case "change":
      return (
        <ChangePlanDialog row={dialog.row} plans={plans} seatsOn={seatsOn} onClose={onClose} />
      );
    case "extend":
      return <ExtendDialog row={dialog.row} onClose={onClose} />;
    case "cancel":
    case "end":
      return <ConfirmChange kind={dialog.kind} row={dialog.row} onClose={onClose} />;
  }
}
