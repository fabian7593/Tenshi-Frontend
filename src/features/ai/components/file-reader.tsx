"use client";

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Dialog, VScroll } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { fileTextAction } from "../actions/files";
import type { FileRef, FileText } from "../files-rules";
import { useFileDownload } from "./use-file-download";

/**
 * A file of the AI, open to read (3.1.27): its text, which is what the AI reads of it, and "Download" for who may take
 * the file. Reading it uses no credits.
 */
export function FileReader({ file, onClose }: { file: FileRef; onClose: () => void }) {
  const t = useTranslations("ai.files");
  const errors = useErrorText();
  const [read, setRead] = useState<FileText | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const { downloading, download } = useFileDownload();
  const { id, conversationId } = file;

  useEffect(() => {
    let gone = false;
    void fileTextAction({ id, conversationId }).then((result) => {
      if (gone) return;
      if (result.ok === true) setRead(result.file);
      else setError(result.view);
    });
    return () => {
      gone = true;
    };
  }, [id, conversationId]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={file.name}
      description={t("reads")}
      className="max-w-2xl overflow-hidden"
      footer={
        <>
          {read?.canDownload === true ? (
            <Button
              variant="secondary"
              disabled={downloading !== null}
              onClick={() => void download(file)}
              data-testid="ai-file-download"
            >
              <Download aria-hidden />
              {t("download")}
            </Button>
          ) : null}
          <Button onClick={onClose}>{t("close")}</Button>
        </>
      }
    >
      {error !== null ? (
        <p className="m-0 text-sm text-danger" role="alert">
          {errors.text(error)}
        </p>
      ) : read === null ? (
        <p className="m-0 flex items-center gap-2 text-sm text-muted" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t("opening")}
        </p>
      ) : (
        <>
          <VScroll
            label={file.name}
            className="max-h-[55dvh] rounded-md border border-border bg-surface-2 p-3"
          >
            <div
              className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]"
              data-testid="ai-file-text"
            >
              {read.text}
            </div>
          </VScroll>
          {read.cut ? (
            <p className="m-0 text-xs text-muted">
              {read.canDownload ? t("cutDownload") : t("cut")}
            </p>
          ) : null}
          {read.canDownload ? null : (
            <p className="m-0 text-xs text-muted" data-testid="ai-file-no-download">
              {t("noDownload")}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
