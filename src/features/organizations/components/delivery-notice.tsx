"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { CopyField, InlineAlert } from "@/components/ui";
import type { InvitationDelivery } from "../invitations-rules";

/**
 * What an invitation or a new send answers. A link made to share ("copy a link", or "New link" in the list) shows the
 * link big, with the one-time note. An email that went out says so, and keeps the link in a fold-away detail.
 * The backend keeps only a hash of the link, so it is shown once (the same as a token on GitHub or Stripe).
 */
export function DeliveryNotice({ delivery }: { delivery: InvitationDelivery }) {
  const t = useTranslations("organizations.invitations.delivery");
  const link = (
    <CopyField
      value={delivery.acceptUrl}
      copyLabel={t("copy")}
      copiedLabel={t("copied")}
      aria-describedby={undefined}
    />
  );
  return (
    <InlineAlert tone="success">
      <div className="flex flex-col gap-2" data-testid="delivery">
        <span className="flex items-center gap-1.5 font-semibold">
          <Check className="size-4" aria-hidden="true" />
          {delivery.emailSent
            ? t("sent", { email: delivery.invitation.email })
            : t("created", { email: delivery.invitation.email })}
        </span>
        {delivery.emailSent ? (
          <details className="group">
            <summary className="cursor-pointer text-[13px] font-medium text-accent outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {t("preferLink")}
            </summary>
            <div className="mt-2 flex flex-col gap-2">
              <span className="text-[13px] text-muted">{t("linkHint")}</span>
              {link}
            </div>
          </details>
        ) : (
          <>
            {link}
            <span className="text-[13px] text-muted">{t("linkHint")}</span>
          </>
        )}
      </div>
    </InlineAlert>
  );
}
