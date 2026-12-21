"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { InlineAlert, Progress } from "@/components/ui";
import { useFileAddress } from "@/lib/drawn-for/use-file-address";
import type { ImportProgress } from "../dal/imports";

/** Step 4: the import runs in the background; then how many rows were added, and the rows with errors as a file. */
export function StepResult({ progress }: { progress: ImportProgress }) {
  const t = useTranslations("imports.result");
  const fileOf = useFileAddress();
  if (progress.status === "pending" || progress.status === "running") {
    return (
      <div className="flex flex-col gap-3">
        <Progress label={t("working")} value={null} />
        <p className="text-sm text-muted" aria-live="polite">
          {progress.rows > 0 ? t("workingRows", { rows: progress.rows }) : t("working")}
        </p>
        <p className="text-[13px] text-muted">{t("background")}</p>
      </div>
    );
  }
  if (progress.status === "failed") {
    return (
      <InlineAlert tone="danger">
        <span className="flex flex-col gap-1">
          <span>{t("failed")}</span>
          {progress.error === null ? null : <span>{progress.error}</span>}
        </span>
      </InlineAlert>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <InlineAlert tone={progress.failed > 0 ? "warning" : "success"}>
        {t("done", { added: progress.added, failed: progress.failed })}
      </InlineAlert>
      {progress.failed > 0 ? (
        <>
          <a
            href={fileOf(`/imports/${String(progress.id)}/errors`)}
            download
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-md px-3 text-sm font-semibold text-accent underline-offset-2 hover:underline"
          >
            <Download className="size-4" aria-hidden />
            {t("download")}
          </a>
          <p className="text-[13px] text-muted">{t("fixAndRetry")}</p>
        </>
      ) : null}
    </div>
  );
}
