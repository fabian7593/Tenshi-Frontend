"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Dialog, Field, InlineAlert, Textarea, toast } from "@/components/ui";
import { approvePaymentAction, rejectPaymentAction } from "../actions/payments-admin";
import { NOTE_MAX, noteIssue, rejectReasonIssue } from "../payments-admin-rules";
import type { AdminPaymentState } from "../platform-state";
import { Failure, type PaymentDialog, type PaymentTarget } from "./payment-dialog-parts";
import { RefundDialog, ResolveDialog } from "./refund-dialogs";
import { useMoneyAction } from "./use-money-action";
import { useFieldHelp } from "./use-field-help";

function ApproveDialog({ payment, onClose }: { payment: PaymentTarget; onClose: () => void }) {
  const t = useTranslations("billing.platformPayments.approve");
  const help = useFieldHelp("payment");
  const [note, setNote] = useState("");
  const { run, pending, failure } = useMoneyAction<AdminPaymentState>(() => {
    toast({ title: t("done"), tone: "success" });
    onClose();
  });
  const issue = noteIssue(note);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
      description={t("body", { reference: payment.reference })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={issue !== null}
            data-testid="approve-confirm"
            onClick={() => {
              run(() => approvePaymentAction(payment.id, note));
            }}
          >
            {t("confirm")}
          </Button>
        </>
      }
    >
      <InlineAlert tone="info">{t("effect")}</InlineAlert>
      <Field
        label={t("note")}
        {...help("approveNote", t("note"))}
        hint={t("noteHint")}
        error={issue === null ? undefined : t("tooLong", { max: NOTE_MAX })}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={3}
            maxLength={NOTE_MAX * 2}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
        )}
      </Field>
      <Failure text={failure} />
    </Dialog>
  );
}

function RejectDialog({ payment, onClose }: { payment: PaymentTarget; onClose: () => void }) {
  const t = useTranslations("billing.platformPayments.reject");
  const help = useFieldHelp("payment");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const { run, pending, failure } = useMoneyAction<AdminPaymentState>(() => {
    toast({ title: t("done"), tone: "success" });
    onClose();
  });
  const issue = rejectReasonIssue(reason);
  const shown = touched && issue !== null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
      description={t("body", { reference: payment.reference })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="danger"
            loading={pending}
            disabled={issue !== null}
            data-testid="reject-confirm"
            onClick={() => {
              run(() => rejectPaymentAction(payment.id, reason));
            }}
          >
            {t("confirm")}
          </Button>
        </>
      }
    >
      <Field
        label={t("reason")}
        {...help("rejectReason", t("reason"))}
        hint={t("reasonHint")}
        required
        error={
          shown ? t(issue === "tooLong" ? "tooLong" : "required", { max: NOTE_MAX }) : undefined
        }
      >
        {(control) => (
          <Textarea
            {...control}
            rows={3}
            maxLength={NOTE_MAX * 2}
            value={reason}
            onBlur={() => {
              setTouched(true);
            }}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
        )}
      </Field>
      <Failure text={failure} />
    </Dialog>
  );
}

/** The dialog that is open on the detail of a payment (if any). */
export function PaymentDialogs({
  dialog,
  payment,
  onClose,
}: {
  dialog: PaymentDialog | null;
  payment: PaymentTarget;
  onClose: () => void;
}) {
  if (dialog === null) return null;
  switch (dialog.kind) {
    case "approve":
      return <ApproveDialog payment={payment} onClose={onClose} />;
    case "reject":
      return <RejectDialog payment={payment} onClose={onClose} />;
    case "refund":
      return <RefundDialog payment={payment} left={dialog.left} onClose={onClose} />;
    case "resolve":
      return <ResolveDialog payment={payment} refund={dialog.refund} onClose={onClose} />;
  }
}
