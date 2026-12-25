"use client";

import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Button, Progress, Sheet } from "@/components/ui";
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
 * with a price, the refusal says what it costs and what there is: "This action costs 5 credits and you have 2". When one
 * more person does not fit in a plan paid per person, the sheet holds the offer of one more seat (`seatOffer`, of billing).
 * When a monthly cap of the AI is used up (phase 3), it says whose cap (the company's or the person's), how much was used and
 * when it starts again; buying credits does not raise a cap, so it offers "Change the caps" to who sets the cap of the
 * company. A person's own cap is raised by someone above them, so the sheet says whom to ask.
 */
export function NeedSheetHost({
  canBuyCredits,
  canChangePlan,
  canChangeCaps,
  seatOffer,
}: {
  canBuyCredits: boolean;
  canChangePlan: boolean;
  /** Who sets the monthly caps of the AI of the company (its AI tab). */
  canChangeCaps: boolean;
  /** "Buy 1 more seat", with its price, or whom to ask: it reads by itself what the person may do. */
  seatOffer: ReactNode;
}) {
  const t = useTranslations("notices.need");
  // The words of the metrics of the plan, the same ones its cards and usage bars use
  const metrics = useTranslations("billing.card.metrics");
  const format = useFormatter();
  const locale = useLocale();
  const pathname = usePathname();
  const [found, setFound] = useState<{ need: Need; on: string } | null>(null);
  const own = useRef(false);
  // It belongs to the page it opened on: going somewhere else (the checkout of the seat) closes it
  const need = found !== null && found.on === pathname ? found.need : null;

  const show = useEffectEvent((next: Need | null) => {
    if (next !== null && !own.current) setFound({ need: next, on: pathname });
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
    setFound(null);
  };
  let title = "";
  let body = "";
  let action: { href: string; label: string } | null = null;
  if (need?.kind === "credits" && need.agency !== undefined) {
    // The agency pays the credits of this space: nobody here buys any
    title = t("agency.title");
    body = joinSentences(
      [
        need.cost === null ? null : t("action.bodyNoBalance", { cost: need.cost }),
        t("agency.body", { agency: need.agency }),
      ].filter((part) => part !== null),
      locale,
    );
  } else if (need?.kind === "credits") {
    if (need.cost === null) {
      title = t("credits.title");
      body = canBuyCredits ? t("credits.body") : t("credits.askOwner");
    } else {
      title = t("action.title");
      body =
        need.available === null
          ? t("action.bodyNoBalance", { cost: need.cost })
          : t("action.body", { cost: need.cost, available: need.available });
      if (!canBuyCredits) body = joinSentences([body, t("action.askOwner")], locale);
    }
    action = canBuyCredits ? { href: "/credits", label: t("credits.action") } : null;
  } else if (need?.kind === "seats") {
    title = t("seats.title");
    body = t("seats.body");
  } else if (need?.kind === "upgrade") {
    title = t("upgrade.title");
    const metric = need.metric;
    if (
      metric !== null &&
      need.limit !== undefined &&
      need.used !== undefined &&
      metrics.has(metric)
    ) {
      // Which limit and how much: "Your plan allows 3 client workspaces and you already use 3."
      body = joinSentences(
        [
          t("upgrade.limit", {
            name: metrics(metric, { count: need.limit }),
            limit: need.limit,
            used: need.used,
          }),
          canChangePlan ? t("upgrade.more") : t("upgrade.askOwnerLimit"),
        ],
        locale,
      );
    } else body = canChangePlan ? t("upgrade.body") : t("upgrade.askOwner");
    action = canChangePlan ? { href: "/billing/plans", label: t("upgrade.action") } : null;
  } else if (need?.kind === "cap") {
    title = t("cap.title");
    // Only the cap of the company is raised by who manages the billing: nobody raises their own cap
    const raises = canChangeCaps && need.cap === "wallet";
    const counted = need.limit !== null && need.used !== null;
    const used =
      need.limit === 0
        ? t("cap.none")
        : counted
          ? t(`cap.${need.cap}`, { used: need.used ?? 0, limit: need.limit ?? 0 })
          : t(`cap.${need.cap}All`);
    const resets =
      need.resetsAt === null
        ? null
        : t("cap.resets", {
            date: format.dateTime(new Date(need.resetsAt), { dateStyle: "long" }),
          });
    body = joinSentences(
      [used, resets, raises ? null : t("cap.askOwner")].filter((part) => part !== null),
      locale,
    );
    action = raises ? { href: "/org/ai", label: t("cap.action") } : null;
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
      {need?.kind === "seats" ? <div className="pt-2">{seatOffer}</div> : null}
      {need?.kind === "cap" && need.limit !== null && need.limit > 0 && need.used !== null ? (
        <div className="pt-2" data-testid="need-cap-bar">
          <Progress label={t("cap.bar")} value={(need.used / need.limit) * 100} />
        </div>
      ) : null}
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
