"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button, Sheet } from "@/components/ui";
import { joinSentences } from "@/lib/i18n/format";
import { NEED_COOKIE, needFromCookies, type Need } from "@/lib/need";

/** The screens that already explain a refusal in full (the plans and the wallet): the sheet does not repeat it there. */
const OWN_SCREENS = ["/billing", "/credits"];

function takeNeed(): Need | null {
  const need = needFromCookies(document.cookie);
  if (need !== null) document.cookie = `${NEED_COOKIE}=; path=/; max-age=0; samesite=lax`;
  return need;
}

/**
 * The one sheet of the app for a refused call: `402` (no credits: "Buy credits"; a limit or a feature of the plan: "Change
 * plan") and `429 quota_exceeded` (it only says when the count starts again). The client of the API leaves a short note in a
 * cookie when a call is refused that way (see `lib/tenshi/need.ts`); this host reads it after each call that goes through
 * `fetch` (a Server Action) and when the page changes, empties it and opens the sheet. Who cannot buy or change a plan is told
 * to ask the owner or an admin. The text is the web's, never the `info` of the backend. When the refused call is an action
 * with a price, what the person has is read before the sheet opens: "This action costs 5 credits and you have 2".
 */
export function NeedSheetHost({
  canBuyCredits,
  canChangePlan,
  readAvailable,
}: {
  canBuyCredits: boolean;
  canChangePlan: boolean;
  /** The credits the person can spend now (`null`: there is no wallet to read). */
  readAvailable: () => Promise<number | null>;
}) {
  const t = useTranslations("notices.need");
  const format = useFormatter();
  const locale = useLocale();
  const pathname = usePathname();
  const [need, setNeed] = useState<Need | null>(null);
  const [available, setAvailable] = useState<number | null>(null);
  const own = useRef(false);

  const show = useEffectEvent((found: Need | null) => {
    if (found === null || own.current) return;
    if (found.kind !== "credits" || found.cost === null) {
      setNeed(found);
      return;
    }
    const openWith = (value: number | null) => {
      setAvailable(value);
      setNeed(found);
    };
    // A balance that cannot be read never keeps the sheet closed: it says only what the action costs
    readAvailable().then(openWith, () => {
      openWith(null);
    });
  });

  useEffect(() => {
    own.current = OWN_SCREENS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  }, [pathname]);

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- kept only to put it back when this host goes away
    const saved = window.fetch;
    const original = saved.bind(window);
    const wrapped: typeof window.fetch = async (...args) => {
      const response = await original(...args);
      // The note is written before the answer arrives: read it now, on the next tick, so the page is ready to show a sheet
      window.setTimeout(() => {
        show(takeNeed());
      }, 0);
      return response;
    };
    window.fetch = wrapped;
    return () => {
      if (window.fetch === wrapped) window.fetch = saved;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      show(takeNeed());
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [pathname]);

  const open = need !== null;
  const close = () => {
    setNeed(null);
  };
  let title = "";
  let body = "";
  let action: { href: string; label: string } | null = null;
  if (need?.kind === "credits") {
    if (need.cost === null) {
      title = t("credits.title");
      body = canBuyCredits ? t("credits.body") : t("credits.askOwner");
    } else {
      title = t("action.title");
      body =
        available === null
          ? t("action.bodyNoBalance", { cost: need.cost })
          : t("action.body", { cost: need.cost, available });
      if (!canBuyCredits) body = joinSentences([body, t("action.askOwner")], locale);
    }
    action = canBuyCredits ? { href: "/credits", label: t("credits.action") } : null;
  } else if (need?.kind === "upgrade") {
    title = t("upgrade.title");
    body = canChangePlan ? t("upgrade.body") : t("upgrade.askOwner");
    action = canChangePlan ? { href: "/billing/plans", label: t("upgrade.action") } : null;
  } else if (need?.kind === "wait") {
    title = t("wait.title");
    body =
      need.resetsAt === null
        ? t("wait.bodyNoDate")
        : t("wait.body", {
            date: format.dateTime(new Date(need.resetsAt), {
              dateStyle: "long",
              timeStyle: "short",
            }),
          });
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      side="bottom"
      title={title}
      description={body}
    >
      <div
        className="flex flex-wrap items-center gap-3 pt-2"
        data-testid={`need-sheet-${need?.kind ?? "none"}`}
      >
        {action === null ? null : (
          <Button asChild variant="primary">
            <Link href={action.href} onClick={close} data-testid="need-action">
              {action.label}
            </Link>
          </Button>
        )}
        <Button variant="secondary" onClick={close} data-testid="need-close">
          {t("close")}
        </Button>
      </div>
    </Sheet>
  );
}
