"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button, Dialog, Field, Input, Textarea } from "@/components/ui";
import { adjustWalletAction } from "../actions/platform";
import type { WalletOwnerType } from "../dal/platform";
import { ADJUST_REASON_MAX, adjustAttemptFor, parseAdjust, type AdjustAttempt } from "../rules";
import { useCreditsAction } from "./use-credits-action";
import { useFieldHelp } from "./use-field-help";

/**
 * "Adjust credits": a signed amount and a mandatory reason. One `Idempotency-Key` per attempt: it is kept while the answer
 * is lost (pressing again sends the same key, so the balance moves once) and renewed after any clear answer. The balance
 * written afterwards is the one the backend reports.
 */
export function AdjustButton({
  ownerType,
  ownerId,
}: {
  ownerType: WalletOwnerType;
  ownerId: string;
}) {
  const t = useTranslations("credits.platform.adjust");
  const help = useFieldHelp("adjust");
  const format = useFormatter();
  const { run, pending, failure, clear } = useCreditsAction();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<"amount" | "reason" | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const attempt = useRef<AdjustAttempt | null>(null);

  const submit = () => {
    const parsed = parseAdjust(amount, reason);
    if (!parsed.ok) {
      setProblem(parsed.problem);
      return;
    }
    setProblem(null);
    // The same attempt (same data) keeps its key; changed data is another attempt
    const next = adjustAttemptFor(attempt.current, amount, reason, () => crypto.randomUUID());
    attempt.current = next;
    const key = next.key;
    run(
      () => adjustWalletAction(ownerType, ownerId, amount, reason, key),
      "",
      (state) => {
        attempt.current = null;
        if (state.ok === true && state.wallet !== undefined)
          setDone(
            t("done", {
              balance: format.number(state.wallet.balance),
              available: format.number(state.wallet.available),
            }),
          );
        setAmount("");
        setReason("");
        setOpen(false);
      },
    );
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            clear();
            setProblem(null);
          }
        }}
        trigger={
          <Button variant="secondary" data-testid="adjust-open">
            {t("button")}
          </Button>
        }
        title={t("dialogTitle")}
        description={t("dialogBody")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="primary"
              loading={pending}
              onClick={submit}
              data-testid="adjust-confirm"
            >
              {t("confirm")}
            </Button>
          </>
        }
      >
        <Field
          label={t("amount")}
          {...help("amount", t("amount"))}
          hint={t("amountHint")}
          error={problem === "amount" ? t("invalidAmount") : undefined}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
              }}
            />
          )}
        </Field>
        <Field
          label={t("reason")}
          {...help("reason", t("reason"))}
          hint={t("reasonHint")}
          error={problem === "reason" ? t("invalidReason") : undefined}
        >
          {(control) => (
            <Textarea
              {...control}
              rows={3}
              maxLength={ADJUST_REASON_MAX}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          )}
        </Field>
        <p className="m-0 text-[13px] text-muted">{t("retryNote")}</p>
        {failure === undefined ? null : (
          <p role="alert" className="m-0 text-[13px] font-medium text-danger">
            {failure}
          </p>
        )}
      </Dialog>
      {done === null ? null : (
        <p role="status" className="m-0 text-sm font-medium text-success" data-testid="adjust-done">
          {done}
        </p>
      )}
    </div>
  );
}
