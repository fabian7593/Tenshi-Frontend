"use client";

import { CheckCircle2, Clock, Loader2, ShieldAlert, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { confirmReturnAction, paymentStatusAction } from "../actions/checkout";
import { readArrival, writeArrival } from "../attempt-store";
import type { PaymentState } from "../state";
import { isSettled, type PaymentView } from "../payment-rules";
import { pollDelayMs, returnViewOf, shouldPoll, waitLeftMs } from "../return-rules";

const wait = (ms: number, signal: { cancelled: boolean }) =>
  new Promise<void>((resolve) => {
    setTimeout(() => {
      resolve();
    }, ms);
  }).then(() => !signal.cancelled);

/**
 * The page where a hosted checkout leaves the customer. Coming back is NOT a confirmation (anybody can open this
 * address). On arrival the page ALWAYS asks the backend once to read the payment from its provider (`confirm`: with the
 * data of the way back when there are some, as Tilopay's saved card, and without them otherwise), so a webhook that is
 * late or badly set up does not leave the payment pending. Then it asks for the state of the payment, waiting a little
 * longer each time, until the time that counts FROM THE ARRIVAL is over (kept in the tab, so a render or a reload does not
 * start it again), and reads the provider once more before giving up. It says "paid" only when the backend says
 * `succeeded`; when the time passes it tells the person they may leave: the result arrives by notice. A payment that came
 * too late to change the plan is kept as balance, so the balance is said with the good news.
 */
export function ReturnStatus({
  payment,
  returned,
  waitSeconds,
  balance = null,
}: {
  payment: PaymentView;
  /** The Tilopay keys of the address (already reduced to the five the backend reads). */
  returned: Readonly<Record<string, string>>;
  waitSeconds: number;
  /** The money in favor of the owner, as the page reads it again once the payment went through. */
  balance?: ReactNode;
}) {
  const t = useTranslations("billing.return");
  const reasons = useTranslations("billing.checkout.failure");
  const seatText = useTranslations("billing.seats");
  const router = useRouter();
  const [current, setCurrent] = useState(payment);
  const [exhausted, setExhausted] = useState(false);
  // The first reading of the provider, made once per visit (a ref keeps it when development runs the effect twice)
  const firstConfirm = useRef<Promise<PaymentState> | null>(null);

  useEffect(() => {
    const signal = { cancelled: false };
    const stopped = () => signal.cancelled;
    void (async () => {
      const now = Date.now();
      const { arrivedAt, leftMs } = waitLeftMs(readArrival(payment.reference), now, waitSeconds);
      writeArrival(payment.reference, arrivedAt);
      const deadline = now + leftMs;
      let status = payment.status;
      const take = (state: PaymentState) => {
        if (state.payment === undefined) return;
        status = state.payment.status;
        setCurrent(state.payment);
      };

      firstConfirm.current ??= confirmReturnAction(payment.id, returned);
      const confirmed = await firstConfirm.current;
      // A page that was refreshed after the payment settled keeps what it already knows
      if (!isSettled(status)) take(confirmed);
      for (let attempt = 0; !stopped() && shouldPoll(status, deadline - Date.now()); attempt += 1) {
        const pause = Math.min(pollDelayMs(attempt), Math.max(0, deadline - Date.now()));
        if (!(await wait(pause, signal))) return;
        take(await paymentStatusAction(payment.id));
      }
      if (stopped()) return;
      // Out of time: one more reading of the provider before saying "we keep confirming"
      if (!isSettled(status)) take(await confirmReturnAction(payment.id, returned));
      if (!stopped()) setExhausted(true);
    })();
    return () => {
      signal.cancelled = true;
    };
  }, [payment, returned, waitSeconds]);

  const view = returnViewOf(current.status, exhausted, current.failureReason !== null);
  useEffect(() => {
    if (view === "success") router.refresh();
  }, [view, router]);

  const trial = current.purpose === "trial_setup";
  // A pack of credits goes back to the wallet, not to the subscription
  const pack = current.purpose === "credit_pack";
  const seats = current.seats ?? null;
  return (
    <div
      className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 rounded-lg border border-border bg-surface p-6"
      data-testid="return-status"
      data-view={view}
    >
      {view === "success" ? (
        <CheckCircle2 aria-hidden className="size-9 text-success" />
      ) : view === "failed" || view === "retry" ? (
        <ShieldAlert aria-hidden className="size-9 text-danger" />
      ) : view === "refunded" ? (
        <Undo2 aria-hidden className="size-9 text-muted" />
      ) : view === "waiting" ? (
        <Loader2 aria-hidden className="size-9 animate-spin text-accent" />
      ) : (
        <Clock aria-hidden className="size-9 text-warning" />
      )}
      <div role="status" className="flex flex-col gap-2">
        <h1 className="m-0 font-display text-2xl font-bold">{t(`${view}.title`)}</h1>
        <p className="m-0 text-muted">
          {view === "success" && trial
            ? t("success.trialBody")
            : view === "success" && pack
              ? t("success.packBody")
              : view === "failed" || view === "retry"
                ? current.failureReason !== null && reasons.has(current.failureReason)
                  ? reasons(current.failureReason)
                  : reasons("generic")
                : t(`${view}.body`)}
        </p>
      </div>
      <p className="m-0 text-[13px] text-muted">
        {t("reference", { reference: current.reference })}
      </p>
      {seats === null || view !== "success" ? null : (
        <p className="m-0 font-semibold" data-testid="return-seats">
          {seatText("have", { seats })}
        </p>
      )}
      {view === "success" && !pack ? balance : null}
      <div className="flex flex-wrap gap-2">
        {/* Seats are bought to bring people in: that is the next step */}
        {seats === null || view !== "success" ? null : (
          <Button asChild variant="primary">
            <Link href="/org/invitations" data-testid="return-to-invite">
              {seatText("invite")}
            </Link>
          </Button>
        )}
        {/* The same payment is still open: it goes on from its page */}
        {view === "retry" ? (
          <Button asChild variant="primary">
            <Link href={`/billing/payments/${String(current.id)}`} data-testid="return-retry">
              {t("retry.button")}
            </Link>
          </Button>
        ) : null}
        <Button asChild variant={view === "failed" ? "primary" : "secondary"}>
          <Link
            href={
              pack
                ? "/credits"
                : view === "failed" && !(seats !== null && current.purpose === "change")
                  ? "/billing/plans"
                  : "/billing"
            }
            data-testid="return-continue"
          >
            {pack
              ? view === "failed"
                ? t("tryAgainPack")
                : t("toCredits")
              : view === "failed"
                ? t("tryAgain")
                : t("toSubscription")}
          </Link>
        </Button>
      </div>
      <p className="m-0 text-[13px] text-muted">{t("notAConfirmation")}</p>
    </div>
  );
}
