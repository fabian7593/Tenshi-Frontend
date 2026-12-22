"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Dialog, Field, Select, Textarea, toast, type SelectOption } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import {
  cancelSubscriptionAction,
  resumeSubscriptionAction,
  undoChangeAction,
} from "../actions/subscription";
import { CANCEL_COMMENT_MAX, cancelReasonKey } from "../cancel-rules";
import type { PlanOver } from "../plan-fit-rules";
import type { SubscriptionState } from "../state";
import { PausePreviewNote } from "./pause-preview";
import { useFieldHelp } from "./use-field-help";

/**
 * Runs an action of the subscription: the toast on success and a new read of the page; the failure comes back as codes
 * and is written with the texts of the web (never the `info` of the backend).
 */
function useSubscriptionAction() {
  const router = useRouter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [reason, setReason] = useState<string | undefined>(undefined);
  const run = (
    action: () => Promise<SubscriptionState>,
    /** What the toast says: a text, or the one for how it ended. */
    done: string | ((result: SubscriptionState) => string),
    /** What else to do; an address takes the person there instead of reading this page again. */
    after?: (result: SubscriptionState) => string | undefined,
  ): void => {
    setFailure(undefined);
    setReason(undefined);
    startTransition(async () => {
      const result = await action();
      if (result.ok === true) {
        toast({ title: typeof done === "string" ? done : done(result), tone: "success" });
        const goTo = after?.(result);
        // One of the two: a refresh would cancel the navigation
        if (goTo === undefined) router.refresh();
        else router.replace(goTo);
      } else {
        setReason(result.view?.reason);
        setFailure(errors.text(result.view));
      }
    });
  };
  return {
    run,
    pending,
    failure,
    reason,
    clear: () => {
      setFailure(undefined);
    },
  };
}

/**
 * "Resume subscription": takes back the cancel while the period has not ended; nothing is charged. When nobody charges the
 * next period any more, the page is opened again with the way to pay it.
 */
export function ResumeButton() {
  const t = useTranslations("billing.subscription");
  const { run, pending, failure } = useSubscriptionAction();
  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="secondary"
        loading={pending}
        onClick={() => {
          run(
            resumeSubscriptionAction,
            ({ byHand }) => t(byHand === true ? "resume.doneByHand" : "resume.done"),
            ({ byHand }) => (byHand === true ? "/billing?resumed=1" : undefined),
          );
        }}
      >
        {t("resume.button")}
      </Button>
      {failure === undefined ? null : (
        <span role="alert" className="text-[13px] font-medium text-danger">
          {failure}
        </span>
      )}
    </span>
  );
}

/** "Undo the change": takes back the downgrade, or the fewer `seats`, that waits for the end of the period. */
export function UndoChangeButton({ seats = false }: { seats?: boolean }) {
  const t = useTranslations("billing.subscription");
  const seatText = useTranslations("billing.seats");
  const { run, pending, failure, reason } = useSubscriptionAction();
  // `next_period_paid`: the next period was already paid at the price of the new plan, so the change cannot be undone: the
  // button goes and the text says why (it comes back with the page when the subscription changes)
  if (reason === "next_period_paid")
    return (
      <span role="status" className="text-[13px] text-muted" data-testid="undo-paid">
        {seats ? seatText("paidAlready") : t("scheduled.paidAlready")}
      </span>
    );
  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="secondary"
        loading={pending}
        onClick={() => {
          run(undoChangeAction, seats ? seatText("undone") : t("scheduled.undone"));
        }}
      >
        {t("scheduled.undo")}
      </Button>
      {failure === undefined ? null : (
        <span role="alert" className="text-[13px] font-medium text-danger">
          {failure}
        </span>
      )}
    </span>
  );
}

const NO_REASON = "none";

/**
 * "Cancel subscription": the access stays until the end of what is paid (or, in a trial, until the trial ends and nothing
 * is charged). The reason (one of five) and the comment are optional and only go to the audit of the backend.
 */
export function CancelButton({
  endsOn,
  trial,
  reasons,
  pause = null,
}: {
  endsOn: string;
  trial: boolean;
  /** The reasons the backend offers (`billing.cancel_reasons`); none: the reason field is not drawn. */
  reasons: readonly string[];
  /** What the default plan would not fit (a company): the dialog says what will be paused that day. */
  pause?: { planName: string; over: readonly PlanOver[] } | null;
}) {
  const t = useTranslations("billing.subscription");
  const help = useFieldHelp("subscription");
  const format = useFormatter();
  const { run, pending, failure, clear } = useSubscriptionAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(NO_REASON);
  const [comment, setComment] = useState("");
  const date = format.dateTime(new Date(endsOn), { dateStyle: "long" });
  const options: SelectOption[] = [
    { value: NO_REASON, label: t("cancel.reasonNone") },
    ...reasons.map((value) => ({ value, label: t(`cancel.reasons.${cancelReasonKey(value)}`) })),
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) clear();
      }}
      trigger={<Button variant="secondary">{t("cancel.button")}</Button>}
      title={t("cancel.title")}
      description={trial ? t("cancel.bodyTrial", { date }) : t("cancel.body", { date })}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(false);
              clear();
            }}
          >
            {t("cancel.keep")}
          </Button>
          <Button
            variant="danger"
            loading={pending}
            onClick={() => {
              run(
                () => cancelSubscriptionAction(reason === NO_REASON ? "" : reason, comment),
                t("cancel.done", { date }),
                () => {
                  setOpen(false);
                  setReason(NO_REASON);
                  setComment("");
                },
              );
            }}
          >
            {t("cancel.confirm")}
          </Button>
        </>
      }
    >
      {pause === null ? null : <PausePreviewNote planName={pause.planName} over={pause.over} />}
      {reasons.length === 0 ? null : (
        <Field label={t("cancel.reason")} {...help("reason", t("cancel.reason"))}>
          {(control) => (
            <Select
              id={control.id}
              label={t("cancel.reason")}
              value={reason}
              onValueChange={setReason}
              options={options}
            />
          )}
        </Field>
      )}
      <Field
        label={t("cancel.comment")}
        {...help("comment", t("cancel.comment"))}
        hint={t("cancel.commentHint", { max: CANCEL_COMMENT_MAX })}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={3}
            maxLength={CANCEL_COMMENT_MAX}
            value={comment}
            onChange={(event) => {
              setComment(event.target.value);
            }}
          />
        )}
      </Field>
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {failure}
        </p>
      )}
    </Dialog>
  );
}
