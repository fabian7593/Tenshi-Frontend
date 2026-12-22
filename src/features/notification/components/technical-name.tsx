"use client";

import { useTranslations } from "next-intl";
import { CopyButton, Fold } from "@/components/ui";

/** The name the code of the project uses to send a notification: only who programs it needs it, so it stays folded. */
export function TechnicalName({ code }: { code: string }) {
  const t = useTranslations("notification.technical");
  return (
    <Fold title={t("title")}>
      <p className="m-0 mb-2 text-sm text-muted">{t("body")}</p>
      <span className="flex flex-wrap items-center gap-2">
        <code className="break-all rounded-md bg-surface-2 px-3 py-2 font-mono text-sm">
          {code}
        </code>
        <CopyButton value={code} label={t("copy")} copiedLabel={t("copied")} />
      </span>
    </Fold>
  );
}
