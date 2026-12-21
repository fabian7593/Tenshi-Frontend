"use client";

import { useFormatter, useTranslations } from "next-intl";
import { InfoTip, Skeleton, Tabs } from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import type { AnnouncementPreview } from "../dal/email";

/**
 * "Check and send": how many people get it (by language, and who is left out) and the email of each language in a
 * sandboxed frame. [problem]: the count failed, so the alert of the composer says why instead of a skeleton.
 */
export function AnnouncementReview({
  preview,
  problem,
}: {
  preview: AnnouncementPreview | null;
  problem: unknown;
}) {
  const t = useTranslations("email.composer");
  const format = useFormatter();
  const help = (name: string) => t("helpLabel", { name });
  return (
    <>
      {preview === null ? (
        problem === null ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <p className="text-sm text-muted">{t("review.counting")}</p>
            <Skeleton className="h-24" />
            <Skeleton className="h-64" />
          </div>
        ) : null
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <p className="font-display text-2xl font-semibold" data-testid="recipients">
              {t("review.recipients", { count: preview.recipients })}
            </p>
            {preview.byLanguage.length > 1 ? (
              <p className="text-sm text-muted">
                {format.list(
                  preview.byLanguage.map((item) =>
                    t("review.byLanguage", {
                      language: languageName(item.language),
                      count: item.people,
                    }),
                  ),
                )}
              </p>
            ) : null}
            {preview.unsubscribed > 0 ? (
              <p className="text-sm text-muted">
                {t("review.unsubscribed", { count: preview.unsubscribed })}
              </p>
            ) : null}
            {preview.withoutConsent > 0 ? (
              <p className="text-sm text-muted">
                {t("review.withoutConsent", { count: preview.withoutConsent })}
              </p>
            ) : null}
          </div>
          <section aria-labelledby="announcement-preview" className="flex flex-col gap-2">
            <h2
              id="announcement-preview"
              className="flex items-center gap-1.5 text-sm font-semibold"
            >
              {t("review.preview")}
              <InfoTip label={help(t("review.preview"))} help={t("review.previewHelp")} />
            </h2>
            <Tabs
              label={t("review.preview")}
              items={preview.previews.map((item) => ({
                value: item.language,
                label: languageName(item.language),
                lang: item.language,
                content: (
                  <div className="flex flex-col gap-2 pt-3">
                    <p className="text-sm">
                      <span className="text-muted">{t("review.subject")} </span>
                      <span lang={item.language} className="font-medium">
                        {item.subject}
                      </span>
                    </p>
                    <iframe
                      title={t("review.previewOf", { language: languageName(item.language) })}
                      sandbox=""
                      srcDoc={item.html}
                      className="h-[32rem] w-full rounded-md border border-border bg-white"
                    />
                  </div>
                ),
              }))}
            />
          </section>
        </div>
      )}
    </>
  );
}
