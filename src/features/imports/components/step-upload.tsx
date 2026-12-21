"use client";

import { useLocale, useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Button, FileUpload } from "@/components/ui";
import { formatBytes } from "@/lib/i18n/format";
import { saveText } from "@/lib/save-file";
import type { TrayItem } from "@/features/uploads";
import { delimiterFor, templateCsv } from "../rules";

/** Step 1: the CSV file. It goes up through the tray (it may be paused there, and survives a reload). */
export function StepUpload({
  importer,
  item,
  onFile,
  onRemove,
}: {
  importer: { label: string; fields: readonly { label: string }[]; delimiter: string | null };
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
      <div className="flex flex-col items-start gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            saveText(
              templateCsv(
                importer.fields.map((field) => field.label),
                importer.delimiter ?? delimiterFor(navigator.language),
              ),
              `${importer.label} - ${t("templateName")}.csv`,
              "text/csv;charset=utf-8",
            );
          }}
        >
          <Download aria-hidden className="size-4" />
          {t("template")}
        </Button>
        <p className="text-[13px] text-muted">{t("templateHelp")}</p>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer py-1 text-[13px] font-medium text-muted">
          {t("how.title")}
        </summary>
        <ul className="m-0 mt-1 flex list-disc flex-col gap-1 pl-5 text-[13px] text-muted">
          <li>{t("how.excel")}</li>
          <li>{t("how.sheets")}</li>
        </ul>
      </details>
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
        emptyText={(name) => t("empty", { name })}
        formatSize={(bytes) => formatBytes(bytes, locale)}
      />
    </div>
  );
}
