"use client";

import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import { Banner, Button } from "@/components/ui";
import { joinSentences } from "@/lib/i18n/format";
import { hiddenOn, visibleNotice, type AppNotice, type NoticeKind } from "../rules";

const KEY = "tenshi.notices.dismissed";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
/** A notice dismissed in this tab stays dismissed until the tab closes (a session, as the spec says). */
function dismiss(id: string): void {
  const next = [
    ...new Set([
      ...read()
        .split("\n")
        .filter((item) => item !== ""),
      id,
    ]),
  ].join("\n");
  try {
    window.sessionStorage.setItem(KEY, next);
  } catch {
    // A browser that refuses the storage keeps the banner until the next page: nothing else to do
  }
  listeners.forEach((listener) => {
    listener();
  });
}

/**
 * Where each notice leads: the subscription or the wallet. One with something to pay by hand (`toPay`) has the button of
 * the checkout instead.
 */
const LINK: Record<NoticeKind, { href: string; action: string; needsPay: boolean }> = {
  pastDue: { href: "/billing", action: "seePlan", needsPay: false },
  payDue: { href: "/billing", action: "seePlan", needsPay: false },
  ending: { href: "/billing", action: "keepPlan", needsPay: true },
  trialEnding: { href: "/billing", action: "seePlan", needsPay: false },
  noCredits: { href: "/credits", action: "buyCredits", needsPay: true },
  lowCredits: { href: "/credits", action: "buyCredits", needsPay: true },
  paymentRejected: { href: "/billing/payments", action: "seePayment", needsPay: false },
  paymentApproved: { href: "/billing/payments", action: "seePayment", needsPay: false },
};

/**
 * The one banner of the app: the first notice by priority that was not dismissed in this session. The payment that failed has
 * no close button. The dates are the backend's. A page that already says it in full (the subscription, the wallet) does not
 * repeat it. What a person cannot do (pay, when only the owner or an admin can) is not offered: the text says who can.
 */
export function NoticeBanner({
  notices,
  canPay,
  payNow,
}: {
  notices: readonly AppNotice[];
  canPay: boolean;
  /** The button that pays the period that is due. */
  payNow: ReactNode;
}) {
  const t = useTranslations("notices");
  const format = useFormatter();
  const locale = useLocale();
  const pathname = usePathname();
  const stored = useSyncExternalStore(subscribe, read, () => "");
  const dismissed = new Set(stored.split("\n"));
  const shown = visibleNotice(
    notices.filter((notice) => !hiddenOn(notice.kind, pathname)),
    dismissed,
  );
  const close = useCallback((id: string) => {
    dismiss(id);
  }, []);
  if (shown === null) return null;
  const link = LINK[shown.kind];
  const date =
    shown.date === null ? "" : format.dateTime(new Date(shown.date), { dateStyle: "long" });
  const offer = (!link.needsPay && shown.toPay !== true) || canPay;
  // A charge that failed and is tried again by itself asks nothing of the person
  const body = shown.kind === "pastDue" && shown.toPay !== true ? "bodyAuto" : "body";
  return (
    <Banner
      key={shown.id}
      tone={shown.tone}
      {...(shown.dismissible
        ? {
            closeLabel: t("close"),
            onClose: () => {
              close(shown.id);
            },
          }
        : {})}
      className="mb-4"
    >
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-2"
        data-testid={`notice-${shown.kind}`}
      >
        {/* On a phone the button goes under the text, which needs the whole width */}
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <p className="m-0 font-semibold">{t(`${shown.kind}.title`)}</p>
          <p className="m-0 text-sm">
            {joinSentences(
              [
                t(`${shown.kind}.${body}`, {
                  date,
                  left: format.number(shown.left?.available ?? 0),
                  total: format.number(shown.left?.total ?? 0),
                }),
                ...(offer ? [] : [t("askOwner")]),
              ],
              locale,
            )}
          </p>
        </div>
        {!offer ? null : shown.toPay === true ? (
          payNow
        ) : (
          <Button asChild size="sm" variant="secondary">
            <Link href={link.href} data-testid="notice-action">
              {t(`actions.${link.action}`)}
            </Link>
          </Button>
        )}
      </div>
    </Banner>
  );
}
