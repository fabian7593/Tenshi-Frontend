import { Wallet } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { joinSentences } from "@/lib/i18n/format";
import { formatMoney } from "../money";
import type { MySubscription } from "../subscription-rules";

/**
 * The money the owner has in favor (the time of a plan it did not use) and what it is for: the payments of a plan, never
 * the packs of credits. Nothing is drawn without a balance. It is said to come off the next payment only when the backend
 * says so in the next charge.
 */
export function OwnerBalance({ data }: { data: MySubscription }) {
  const t = useTranslations("billing.subscription.balance");
  const format = useFormatter();
  const locale = useLocale();
  const { ownerCredit, subscription } = data;
  if (ownerCredit.length === 0) return null;
  const next = subscription?.nextCharge ?? null;
  const use = next === null ? "buying" : next.credit > 0 ? "next" : "kept";
  return (
    <p className="m-0 flex items-start gap-2 text-sm" data-testid="owner-balance">
      <Wallet className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
      <span className="min-w-0">
        {joinSentences(
          [
            t("have", {
              amount: format.list(
                ownerCredit.map((credit) => formatMoney(credit.amount, credit.currency, locale)),
              ),
            }),
            t(use),
          ],
          locale,
        )}
      </span>
    </p>
  );
}
