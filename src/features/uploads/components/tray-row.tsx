"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button, Progress } from "@/components/ui";
import { formatBytes } from "@/lib/i18n/format";
import { percentOf, type TrayItem } from "../rules";
import { chooseFileAgain, dismissUpload, pauseUpload, resumeUpload } from "../tray-engine";

/** One upload of the tray: its name, its bar, what is happening, and what the person can do with it. */
export function TrayRow({
  item,
  onCancel,
}: {
  item: TrayItem;
  onCancel: (item: TrayItem) => void;
}) {
  const t = useTranslations("uploads.tray");
  const locale = useLocale();
  const picker = useRef<HTMLInputElement>(null);
  const [wrongFile, setWrongFile] = useState(false);
  const percent = percentOf(item);
  const tone = item.state === "failed" ? "danger" : item.state === "done" ? "success" : "accent";

  const status = (() => {
    if (item.state === "done") return t("done");
    if (item.state === "paused") return t("paused");
    if (item.state === "needs-file")
      return wrongFile ? t("notSame", { name: item.name }) : t("needsFile");
    if (item.state === "failed") return t(`problem.${item.problem ?? "failed"}`);
    return t("sent", {
      sent: formatBytes(Math.min(item.size, item.sent + item.sending), locale),
      size: formatBytes(item.size, locale),
    });
  })();

  const picked = async (file: File | undefined) => {
    if (file === undefined) return;
    setWrongFile(!(await chooseFileAgain(item.key, file)));
  };

  return (
    <li className="flex flex-col gap-1.5 py-2.5">
      <p className="truncate text-sm font-medium" title={item.name}>
        {item.name}
      </p>
      <Progress
        label={t("progressOf", { name: item.name })}
        value={percent}
        tone={tone}
        showValue
      />
      <p
        className={item.state === "failed" ? "text-[13px] text-danger" : "text-[13px] text-muted"}
        role={item.state === "failed" ? "alert" : undefined}
      >
        {status}
      </p>
      {item.state === "done" ? null : (
        <div className="flex flex-wrap gap-2">
          {item.resumable && item.state === "uploading" && item.tusId !== null ? (
            <Button size="sm" variant="secondary" onClick={() => void pauseUpload(item.key)}>
              {t("pause")}
            </Button>
          ) : null}
          {item.state === "paused" ? (
            <Button size="sm" variant="secondary" onClick={() => void resumeUpload(item.key)}>
              {t("resume")}
            </Button>
          ) : null}
          {item.state === "needs-file" ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => picker.current?.click()}>
                {t("choose")}
              </Button>
              <input
                ref={picker}
                type="file"
                className="sr-only"
                tabIndex={-1}
                aria-label={t("choose")}
                onChange={(event) => void picked(event.target.files?.[0])}
              />
            </>
          ) : null}
          {item.state === "failed" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                dismissUpload(item.key);
              }}
            >
              {t("dismiss")}
            </Button>
          ) : null}
          {item.resumable && item.state !== "failed" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onCancel(item);
              }}
            >
              {t("cancel")}
            </Button>
          ) : null}
        </div>
      )}
    </li>
  );
}
