"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button, Checkbox, Dialog } from "@/components/ui";
import { formatBytes } from "@/lib/i18n/format";
import type { SourceLimits } from "../sources-rules";

/**
 * Before a file is added (P6): its size, what preparing it for the AI costs, what each question then costs and the
 * space left in the plan. The cost and the limits are seen before accepting, not after.
 */
export function AddSourceDialog({
  name,
  bytes,
  pages,
  limits,
  canShare,
  share,
  onShareChange,
  onAccept,
  onCancel,
}: {
  name: string;
  bytes: number;
  pages: number;
  limits: SourceLimits;
  /** An agency: the file may be shared with its client workspaces at once. */
  canShare: boolean;
  share: boolean;
  onShareChange: (share: boolean) => void;
  onAccept: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("ai.sources");
  const format = useFormatter();
  const locale = useLocale();
  const storage = limits.storageMb;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title={t("confirm.title", { name })}
      footer={
        <>
          <Button onClick={onCancel}>{t("confirm.cancel")}</Button>
          <Button variant="primary" onClick={onAccept}>
            {t("confirm.add")}
          </Button>
        </>
      }
    >
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted">{t("confirm.size")}</dt>
        <dd className="m-0">
          {t("confirm.sizeText", { pages, size: formatBytes(bytes, locale) })}
        </dd>
        <dt className="text-muted">{t("confirm.prepare")}</dt>
        <dd className="m-0">
          {limits.indexCredits === null || limits.indexCredits === 0
            ? t("confirm.free")
            : t("confirm.credits", { credits: format.number(limits.indexCredits) })}
        </dd>
        <dt className="text-muted">{t("confirm.each")}</dt>
        <dd className="m-0">{t("confirm.eachText")}</dd>
        {storage.limit === null ? null : (
          <>
            <dt className="text-muted">{t("confirm.left")}</dt>
            <dd className="m-0">
              {t("files.ofMb", {
                used: format.number(Math.max(0, storage.limit - storage.used), {
                  maximumFractionDigits: 1,
                }),
                limit: format.number(storage.limit),
              })}
            </dd>
          </>
        )}
      </dl>
      {canShare ? (
        <Checkbox
          className="mt-4"
          checked={share}
          onChange={(event) => {
            onShareChange(event.target.checked);
          }}
          label={t("confirm.share")}
        />
      ) : null}
    </Dialog>
  );
}
