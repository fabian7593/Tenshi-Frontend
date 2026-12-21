"use client";

import { useLocale, useTranslations } from "next-intl";
import { FileUpload } from "@/components/ui";
import { formatBytes } from "@/lib/i18n/format";
import type { TrayItem } from "@/features/uploads";

/** Step 1: the CSV file. It goes up through the tray (it may be paused there, and survives a reload). */
export function StepUpload({
  item,
  onFile,
  onRemove,
}: {
  item: TrayItem | null;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("imports.upload");
  const tray = useTranslations("uploads.tray");
  const locale = useLocale();
  const percent =
    item === null || item.size <= 0
      ? undefined
      : Math.min(100, Math.floor(((item.sent + item.sending) * 100) / item.size));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t("help")}</p>
      <FileUpload
        prompt={t("prompt")}
        rules={t("rules")}
        accept=".csv,text/csv"
        multiple={false}
        disabled={item !== null && item.state !== "failed"}
        items={
          item === null
            ? []
            : [
                {
                  id: item.key,
                  name: item.name,
                  size: item.size,
                  progress: item.state === "done" ? 100 : percent,
                  ...(item.state === "failed"
                    ? { error: tray(`problem.${item.problem ?? "failed"}`) }
                    : {}),
                },
              ]
        }
        onFiles={(files) => {
          const file = files[0];
          if (file !== undefined) onFile(file);
        }}
        onRemove={onRemove}
        removeLabel={(name) => t("remove", { name })}
        tooBigText={(name) => t("tooBig", { name })}
        wrongTypeText={(name) => t("wrongType", { name })}
        formatSize={(bytes) => formatBytes(bytes, locale)}
      />
    </div>
  );
}
