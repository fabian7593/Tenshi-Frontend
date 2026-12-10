"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ConfirmDialog, DatePicker, Dialog, Field } from "@/components/ui";
import {
  cancelSubscriptionAtEndAction,
  changeSubscriptionPlanAction,
  endSubscriptionNowAction,
  extendSubscriptionAction,
} from "../actions/subscriptions-admin";
import {
  confirmTextOf,
  dayOf,
  lastDayOf,
  periodEndIssue,
  type SubscriptionRow,
} from "../admin-rules";
import {
  Failure,
  PlanSelect,
  useAdminAction,
  whoOf,
  type AdminDialog,
  type PlanChoice,
} from "./admin-dialog-parts";
import { GiveDialog } from "./give-dialog";

export type { AdminDialog, PlanChoice } from "./admin-dialog-parts";

function ChangePlanDialog({
  row,
  plans,
  onClose,
}: {
  row: SubscriptionRow;
  plans: readonly PlanChoice[];
  onClose: () => void;
}) {
  const t = useTranslations("billing.admin");
  const [plan, setPlan] = useState(row.planCode);
  const { run, pending, failure } = useAdminAction(t("changeDialog.done"), onClose);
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
            disabled={plan === row.planCode}
            onClick={() => {
              run(() => changeSubscriptionPlanAction(row.id, plan));
            }}
          >
            {t("changeDialog.confirm")}
          </Button>
        </>
      }
    >
      <PlanSelect plans={plans} value={plan} onChange={setPlan} label={t("giveDialog.plan")} />
      <Failure text={failure} />
    </Dialog>
  );
}

function ExtendDialog({ row, onClose }: { row: SubscriptionRow; onClose: () => void }) {
  const t = useTranslations("billing.admin");
  const [day, setDay] = useState(dayOf(lastDayOf(row) ?? row.currentPeriodEnd));
  const { run, pending, failure } = useAdminAction(t("extendDialog.done"), onClose);
  const issue = periodEndIssue(day, new Date());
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
  onClose,
}: {
  dialog: AdminDialog | null;
  plans: readonly PlanChoice[];
  single: boolean;
  onClose: () => void;
}) {
  if (dialog === null) return null;
  switch (dialog.kind) {
    case "give":
      return <GiveDialog fixed={dialog.target} plans={plans} single={single} onClose={onClose} />;
    case "change":
      return <ChangePlanDialog row={dialog.row} plans={plans} onClose={onClose} />;
    case "extend":
      return <ExtendDialog row={dialog.row} onClose={onClose} />;
    case "cancel":
    case "end":
      return <ConfirmChange kind={dialog.kind} row={dialog.row} onClose={onClose} />;
  }
}
