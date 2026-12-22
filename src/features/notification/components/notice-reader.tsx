"use client";

import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui";
import type { TemplateView } from "../versions";
import { NoticeSample } from "./notice-parts";
import { useNoticeWords } from "./use-notice-words";

/** What a notification says, for who may read them and not change them: how it reads, what it is about, how it arrives. */
export function NoticeReader({
  template,
  version,
}: {
  template: TemplateView;
  version: TemplateView["versions"][number];
}) {
  const t = useTranslations("notification");
  const { typeWords } = useNoticeWords();
  const facts = [
    [t("columns.type"), template.settings.type === "" ? "" : typeWords(template.settings.type)],
    [t("columns.channel"), t(template.settings.sendEmail ? "values.both" : "values.app")],
  ].filter(([, value]) => value !== "");
  return (
    <Card data-testid="notice-reader">
      <CardContent className="flex max-w-xl flex-col gap-5">
        <p className="m-0 text-sm text-muted">{t("readOnly")}</p>
        <NoticeSample
          texts={version.texts}
          variables={version.notice?.variables ?? []}
          language={version.language}
        />
        <dl className="m-0 flex flex-col gap-2 text-sm">
          {facts.map(([name, value]) => (
            <div key={name} className="flex flex-wrap gap-x-3">
              <dt className="text-muted">{name}</dt>
              <dd className="m-0">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
