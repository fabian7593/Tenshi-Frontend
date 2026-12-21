"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import {
  Button,
  Dialog,
  Field,
  InlineAlert,
  Input,
  RadioGroup,
  Textarea,
  toast,
} from "@/components/ui";
import { refundPaymentAction, resolveRefundAction } from "../actions/payments-admin";
import { decimalSeparator, formatMoney, minorDigits } from "../money";
import {
  NOTE_MAX,
  noteIssue,
  refundAmountIssue,
  refundAmountOf,
  refundConfirmText,
  refundConfirmed,
  refundIsOpen,
  type RefundView,
} from "../payments-admin-rules";
import type { RefundState } from "../platform-state";
import { Failure, type PaymentTarget } from "./payment-dialog-parts";
import { useMoneyAction } from "./use-money-action";
import { useFieldHelp } from "./use-field-help";

/**
 * Refunds a payment, all of what is left or part of it. Money moves, so the amount is typed again to confirm it. The
 * `Idempotency-Key` belongs to the attempt: while the request is the same (same amount, same reason) the same key goes
 * again, so a retry after a lost answer never refunds twice; another request gets another key.
 */
export function RefundDialog({
  payment,
  left,
  onClose,
}: {
  payment: PaymentTarget;
  left: number;
  onClose: () => void;
}) {
  const t = useTranslations("billing.platformPayments.refund");
  const help = useFieldHelp("refund");
  const locale = useLocale();
  const decimal = decimalSeparator(locale);
  const digits = minorDigits(payment.currency);
  const money = (minor: number) => formatMoney(minor, payment.currency, locale);
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [amountText, setAmountText] = useState("");
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const { run, pending, failure } = useMoneyAction<RefundState>((result) => {
    const open = result.status !== undefined && refundIsOpen(result.status);
    toast({ title: open ? t("pendingDone") : t("done"), tone: open ? "info" : "success" });
    onClose();
  });
  const amount = refundAmountOf(mode, amountText, left, decimal, digits);
  const amountIssue =
    mode === "partial" && amountText.trim() !== ""
      ? refundAmountIssue(amountText, left, decimal, digits)
      : null;
  const reasonIssue = noteIssue(reason);
  const confirmed = amount !== null && refundConfirmed(typed, amount, decimal, digits);

  const send = () => {
    if (amount === null) return;
    const fingerprint = `${String(amount)}|${reason.trim()}`;
    if (attempt.current?.fingerprint !== fingerprint)
      attempt.current = { fingerprint, key: crypto.randomUUID() };
    const key = attempt.current.key;
    run(() => refundPaymentAction(payment.id, amount, reason, key));
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
      description={t("body", { reference: payment.reference, left: money(left) })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="danger"
            loading={pending}
            disabled={!confirmed || reasonIssue !== null}
            data-testid="refund-confirm"
            onClick={send}
          >
            {amount === null ? t("confirmNone") : t("confirm", { amount: money(amount) })}
          </Button>
        </>
      }
    >
      <InlineAlert tone={payment.provider === "manual" ? "warning" : "info"}>
        {payment.provider === "manual" ? t("manualNote") : t("providerNote")}
      </InlineAlert>
      <Field label={t("mode")} {...help("mode", t("mode"))}>
        {(control) => (
          <RadioGroup
            {...control}
            label={t("mode")}
            value={mode}
            onValueChange={(value) => {
              setMode(value === "partial" ? "partial" : "full");
              setTyped("");
            }}
            options={[
              { value: "full", label: t("full", { amount: money(left) }) },
              { value: "partial", label: t("partial"), hint: t("partialHint") },
            ]}
          />
        )}
      </Field>
      {mode === "partial" ? (
        <Field
          label={t("amount")}
          {...help("amount", t("amount"))}
          hint={t("amountHint", { max: money(left) })}
          error={
            amountIssue === null
              ? undefined
              : amountIssue === "tooMuch"
                ? t("tooMuch", { max: money(left) })
                : t("invalidAmount")
          }
        >
          {(control) => (
            <Input
              {...control}
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              invalid={amountIssue !== null}
              onChange={(event) => {
                setAmountText(event.target.value);
                setTyped("");
              }}
            />
          )}
        </Field>
      ) : null}
      <Field
        label={t("reason")}
        {...help("reason", t("reason"))}
        hint={t("reasonHint")}
        error={reasonIssue === null ? undefined : t("tooLong", { max: NOTE_MAX })}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={2}
            maxLength={NOTE_MAX * 2}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
        )}
      </Field>
      {amount === null ? null : (
        <Field
          label={t("typeToConfirm", { amount: refundConfirmText(amount, decimal, digits) })}
          {...help(
            "confirm",
            t("typeToConfirm", { amount: refundConfirmText(amount, decimal, digits) }),
          )}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="decimal"
              autoComplete="off"
              value={typed}
              data-testid="refund-typed"
              onChange={(event) => {
                setTyped(event.target.value);
              }}
            />
          )}
        </Field>
      )}
      <Failure text={failure} />
    </Dialog>
  );
}

/** Closes a refund the provider left open: the admin looked at the provider and says what happened. */
export function ResolveDialog({
  payment,
  refund,
  onClose,
}: {
  payment: PaymentTarget;
  refund: RefundView;
  onClose: () => void;
}) {
  const t = useTranslations("billing.platformPayments.resolve");
  const help = useFieldHelp("refund");
  const locale = useLocale();
  const [outcome, setOutcome] = useState<"succeeded" | "failed">("succeeded");
  const [note, setNote] = useState("");
  const { run, pending, failure } = useMoneyAction<RefundState>(() => {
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
      description={t("body", {
        amount: formatMoney(refund.amount, refund.currency, locale),
        reference: payment.reference,
      })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={issue !== null}
            data-testid="resolve-confirm"
            onClick={() => {
              run(() => resolveRefundAction(payment.id, refund.id, outcome, note));
            }}
          >
            {t("confirm")}
          </Button>
        </>
      }
    >
      <InlineAlert tone="warning">{t("check")}</InlineAlert>
      <Field label={t("what")} {...help("what", t("what"))}>
        {(control) => (
          <RadioGroup
            {...control}
            label={t("what")}
            value={outcome}
            onValueChange={(value) => {
              setOutcome(value === "failed" ? "failed" : "succeeded");
            }}
            options={[
              { value: "succeeded", label: t("succeeded"), hint: t("succeededHint") },
              { value: "failed", label: t("failed"), hint: t("failedHint") },
            ]}
          />
        )}
      </Field>
      <Field
        label={t("note")}
        {...help("note", t("note"))}
        hint={t("noteHint")}
        error={issue === null ? undefined : t("tooLong", { max: NOTE_MAX })}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={2}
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
