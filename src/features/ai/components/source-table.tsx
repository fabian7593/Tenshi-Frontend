"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Download, Trash2 } from "lucide-react";
import { Badge, ConfirmDialog, IconButton, Switch, toast } from "@/components/ui";
import { useMoment } from "@/lib/i18n/use-moment";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { removeSourceAction, shareSourceAction } from "../actions/sources";
import type { FileRef } from "../files-rules";
import { pagesOf, type SourceRow } from "../sources-rules";
import { FileReader } from "./file-reader";
import { useFileDownload } from "./use-file-download";

/** What the person may do with the sources of this space (the backend checks each call again). */
export interface SourceRights {
  add: boolean;
  remove: boolean;
  /** An agency that may change its sources: it shares them with its client workspaces. */
  share: boolean;
  /** Who takes the file itself (`rag.download` in a company); every reader reads its text. */
  download: boolean;
}

const STATUS_TONE = {
  indexed: "success",
  queued: "neutral",
  indexing: "accent",
  failed: "danger",
} as const;

/** The files of the space: state in words, size, who added each one, and sharing or removing it. */
export function SourceTable({
  rows,
  rights,
  empty,
}: {
  rows: readonly SourceRow[];
  rights: SourceRights;
  empty: string;
}) {
  const t = useTranslations("ai.sources");
  const moment = useMoment();
  const errors = useErrorText();
  const router = useRouter();
  const [removing, setRemoving] = useState<SourceRow | null>(null);
  const [working, start] = useTransition();
  const [reading, setReading] = useState<FileRef | null>(null);
  const { downloading, download } = useFileDownload();
  const tFiles = useTranslations("ai.files");
  const withActions = rights.remove || rights.download;
  const refOf = (row: SourceRow): FileRef => ({ id: row.id, conversationId: null, name: row.name });

  if (rows.length === 0) {
    return empty === "" ? null : <p className="m-0 text-sm text-muted">{empty}</p>;
  }

  const remove = (row: SourceRow) => {
    start(async () => {
      const result = await removeSourceAction(row.id);
      setRemoving(null);
      if (result.ok) {
        toast({ tone: "success", title: t("removed", { name: row.name }) });
        router.refresh();
      } else {
        toast({ tone: "danger", title: errors.text(result.error) });
      }
    });
  };

  const share = (row: SourceRow, value: boolean) => {
    start(async () => {
      const result = await shareSourceAction(row.id, value);
      if (result.ok) router.refresh();
      else toast({ tone: "danger", title: errors.text(result.error) });
    });
  };

  return (
    <>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted">
            <th className="py-2 pr-3 font-medium">{t("table.file")}</th>
            <th className="w-0 py-2 pr-3 font-medium whitespace-nowrap">{t("table.status")}</th>
            <th className="hidden w-0 py-2 pr-6 font-medium whitespace-nowrap sm:table-cell">
              {t("table.size")}
            </th>
            <th className="hidden w-0 py-2 pr-6 font-medium whitespace-nowrap sm:table-cell">
              {t("table.by")}
            </th>
            {rights.share ? (
              <th className="w-0 py-2 pr-3 font-medium whitespace-nowrap">{t("table.shared")}</th>
            ) : null}
            {withActions ? (
              <th className="w-0 py-2 font-medium">
                <span className="sr-only">{t("table.actions")}</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-border align-top last:border-b-0">
              <td className="py-2.5 pr-3">
                {row.chars === 0 ? (
                  <span className="block font-medium [overflow-wrap:anywhere]">{row.name}</span>
                ) : (
                  <button
                    type="button"
                    className="block text-start font-medium text-accent [overflow-wrap:anywhere] hover:underline"
                    aria-label={tFiles("open", { name: row.name })}
                    onClick={() => {
                      setReading(refOf(row));
                    }}
                    data-testid="ai-source-open"
                  >
                    {row.name}
                  </button>
                )}
                <span className="block text-xs text-muted sm:hidden">
                  {t("table.pages", { pages: pagesOf(row.chars) })}
                  {row.uploadedBy === null ? "" : ` · ${row.uploadedBy}`}
                </span>
                {row.status === "failed" ? (
                  <span className="mt-1 block text-xs text-danger">{t("why.notPrepared")}</span>
                ) : null}
              </td>
              <td className="py-2.5 pr-3 whitespace-nowrap">
                <Badge tone={STATUS_TONE[row.status]}>{t(`status.${row.status}`)}</Badge>
              </td>
              <td className="hidden py-2.5 pr-6 whitespace-nowrap sm:table-cell">
                {row.chars === 0 ? "—" : t("table.pages", { pages: pagesOf(row.chars) })}
              </td>
              <td className="hidden py-2.5 pr-6 whitespace-nowrap sm:table-cell">
                {row.fromAgency ? t("table.agency") : (row.uploadedBy ?? "—")}
                <span className="block text-xs text-muted">
                  {moment(row.updated, { dateStyle: "medium" })}
                </span>
              </td>
              {rights.share ? (
                <td className="py-2 pr-3">
                  <Switch
                    checked={row.shared}
                    disabled={working}
                    onCheckedChange={(value) => {
                      share(row, value);
                    }}
                    label={t("table.shareOne", { name: row.name })}
                    className="[&>span:last-child]:sr-only"
                  />
                </td>
              ) : null}
              {withActions ? (
                <td className="py-2 text-right">
                  <div className="flex items-center justify-end gap-2">
                    {rights.download && row.chars > 0 ? (
                      <IconButton
                        variant="ghost"
                        label={tFiles("downloadOne", { name: row.name })}
                        disabled={downloading !== null}
                        onClick={() => void download(refOf(row))}
                        data-testid="ai-source-download"
                      >
                        <Download aria-hidden />
                      </IconButton>
                    ) : null}
                    {rights.remove ? (
                      <IconButton
                        variant="ghost"
                        label={t("table.remove", { name: row.name })}
                        onClick={() => {
                          setRemoving(row);
                        }}
                      >
                        <Trash2 aria-hidden />
                      </IconButton>
                    ) : null}
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {reading === null ? null : (
        <FileReader
          file={reading}
          onClose={() => {
            setReading(null);
          }}
        />
      )}
      {removing === null ? null : (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setRemoving(null);
          }}
          title={t("removeConfirm.title", { name: removing.name })}
          description={t("removeConfirm.body")}
          confirmLabel={t("removeConfirm.yes")}
          cancelLabel={t("removeConfirm.no")}
          confirmVariant="danger"
          pending={working}
          onConfirm={() => {
            remove(removing);
          }}
        />
      )}
    </>
  );
}
