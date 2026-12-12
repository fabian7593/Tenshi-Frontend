import "server-only";
import { getTranslations } from "next-intl/server";
import { loadBilling } from "@/features/auth/server";

/**
 * The tabs of "My subscription". Plan and Usage are for everybody in the company; Payments, Receipts and Billing details
 * are the customer's money: they appear only when a way to pay exists and the person may manage the billing (the pages
 * close the same door on the server, so this only hides the way in).
 */
export async function billingTabs(withMoney: boolean) {
  const [t, billing] = await Promise.all([getTranslations("billing.subscription"), loadBilling()]);
  return [
    { href: "/billing", label: t("tabs.plan"), exact: true },
    { href: "/billing/usage", label: t("tabs.usage") },
    ...(withMoney
      ? [
          { href: "/billing/payments", label: t("tabs.payments") },
          ...(billing.paymentMethods
            ? [{ href: "/billing/payment-methods", label: t("tabs.paymentMethods") }]
            : []),
          { href: "/billing/receipts", label: t("tabs.receipts") },
          { href: "/billing/details", label: t("tabs.details") },
        ]
      : []),
  ];
}
