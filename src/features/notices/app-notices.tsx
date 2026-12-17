import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui";
import { loadBilling, requireFrameContext } from "@/features/auth/server";
import { CheckoutLink } from "@/features/billing";
import { canManageBilling, loadBillingNoticeSource } from "@/features/billing/server";
import { hasWallet, loadCreditsNoticeSource } from "@/features/credits/server";
import { NoticeBanner } from "./components/notice-banner";
import { appNoticesOf, DEFAULT_RENEWAL_NOTICE_DAYS } from "./rules";

/**
 * The notices of the whole app, drawn above every page of the shell. They come from the backend (`/me/subscription`,
 * `/me/credits`, `/me/payments`) and only from the modules that are on: no billing, no subscription notices; no credits, no
 * credit notice. A source that fails is left out (a notice never blocks a page). They are read with each full load or refresh
 * of the page, so a state change shows at the next one. Part of the frame: the gate of the terms is decided by the page.
 */
export async function AppNotices() {
  const { session, context } = await requireFrameContext();
  // With companies the subscription and the wallet are the company's: without one entered there is nothing to say
  if (context.tenancy === "multi" && context.organization === null) return null;
  const billing = await loadBilling();
  const wallet = hasWallet(context);
  if (!billing.available && !wallet) return null;
  const [source, credits] = await Promise.all([
    billing.available
      ? loadBillingNoticeSource(session, { payments: true })
      : Promise.resolve(null),
    wallet ? loadCreditsNoticeSource(session) : Promise.resolve(null),
  ]);
  const notices = appNoticesOf({
    now: new Date(),
    subscription: source?.subscription ?? null,
    renewalNoticeDays: billing.available ? billing.renewalNoticeDays : DEFAULT_RENEWAL_NOTICE_DAYS,
    credits,
    payments: source?.payments ?? [],
    organizationId: context.organization?.id ?? null,
  });
  if (notices.length === 0) return null;
  const t = await getTranslations("notices.actions");
  return (
    <NoticeBanner
      notices={notices}
      canPay={canManageBilling(context)}
      payNow={
        <Button asChild size="sm" variant="secondary">
          <CheckoutLink
            request={{ kind: "renew", planCode: null, priceId: null }}
            data-testid="notice-action"
          >
            {t("payNow")}
          </CheckoutLink>
        </Button>
      }
    />
  );
}
