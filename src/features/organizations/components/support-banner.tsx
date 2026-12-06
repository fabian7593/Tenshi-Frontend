"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { Banner, Button } from "@/components/ui";
import type { SupportMode } from "@/lib/session";
import { visitEndTime } from "../console-rules";

/**
 * The notice on every page while a support visit lasts: where the person is, what the visit may do, when it ends and
 * the way out. It is not dismissable: the visit is something that must not be forgotten. The hour is written in the
 * browser, in its time zone, so the server never guesses it (the text under the `time` tag is allowed to differ).
 */
export function SupportBanner({
  companyName,
  mode,
  until,
  reason,
  leave,
}: {
  companyName: string;
  mode: SupportMode;
  until: string;
  reason: string;
  leave: () => Promise<void>;
}) {
  const t = useTranslations("organizations.support.banner");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  return (
    <div data-testid="support-banner" data-mode={mode}>
      <Banner tone="info">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="flex flex-wrap items-center gap-x-2">
            <b>{t("in", { name: companyName })}</b>
            <span aria-hidden="true">·</span>
            <span>{t(`mode.${mode}`)}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={until} suppressHydrationWarning>
              {t("ends", { time: visitEndTime(until, locale) })}
            </time>
          </span>
          <span className="min-w-0 break-words text-muted">{t("reason", { reason })}</span>
          <Button
            size="sm"
            variant="secondary"
            className="ms-auto"
            loading={pending}
            onClick={() => {
              startTransition(() => leave());
            }}
          >
            {t("leave")}
          </Button>
        </span>
      </Banner>
    </div>
  );
}
