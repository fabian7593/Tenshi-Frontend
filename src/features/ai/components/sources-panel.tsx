"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Card, CardContent, FileUpload } from "@/components/ui";
import { formatBytes } from "@/lib/i18n/format";
import {
  isPending,
  roomForOneMore,
  SOURCE_ACCEPT,
  SOURCE_ROUTE_CEILING,
  type SourceLimits,
  type SourceRow,
} from "../sources-rules";
import { useAddSource } from "../use-add-source";
import { AddSourceDialog } from "./add-source-dialog";
import { SourceTable, type SourceRights } from "./source-table";

export type { SourceRights } from "./source-table";

/** How often the list is drawn again while a file is still being read. */
const REFRESH_MS = 3000;

/**
 * The sources of the space (P5) and adding one (P6): how much of the plan they use, the state of each file with the
 * reason of a failure in words, who added it, and the cost and limits before accepting a new one. The agency's shared
 * sources of a client workspace are listed apart, read only.
 */
export function SourcesPanel({
  rows,
  shared,
  limits,
  rights,
}: {
  rows: readonly SourceRow[];
  /** What the agency shares with this client workspace (read only), or null. */
  shared: readonly SourceRow[] | null;
  limits: SourceLimits | null;
  rights: SourceRights;
}) {
  const t = useTranslations("ai.sources");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const adding = useAddSource(rights.share);
  const { flow } = adding;
  const pending = rows.some(isPending);

  // A file still being read: the list is drawn again until it is ready or failed
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => {
      router.refresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [pending, router]);

  const size = (bytes: number) => formatBytes(bytes, locale);
  const room = limits === null || roomForOneMore(limits);
  // A megabyte is 1024 × 1024 bytes, as the backend counts it: a plan of 20 MB says "20 MB" and takes 20 MB
  const planBytes =
    limits?.maxFileMb == null ? SOURCE_ROUTE_CEILING : limits.maxFileMb * 1024 * 1024;
  const maxBytes = Math.min(SOURCE_ROUTE_CEILING, planBytes);
  const busy = flow.step === "reading" || flow.step === "adding";
  /** "3 of 50", or "3 · no limit" when the plan sets none. */
  const usage = (used: number, limit: number | null, unit: "count" | "mb") => {
    const shown = format.number(used, { maximumFractionDigits: 1 });
    if (limit === null)
      return t(unit === "mb" ? "files.mbNoLimit" : "files.countNoLimit", { used: shown });
    return t(unit === "mb" ? "files.ofMb" : "files.of", {
      used: shown,
      limit: format.number(limit),
    });
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold">{t("files.title")}</h2>
          <p className="m-0 text-sm text-muted">{t("files.body")}</p>
        </div>
        {limits === null ? null : (
          <dl className="m-0 grid grid-cols-2 gap-3 sm:max-w-md">
            <Usage
              label={t("files.count")}
              text={usage(limits.documents.used, limits.documents.limit, "count")}
            />
            <Usage
              label={t("files.space")}
              text={usage(limits.storageMb.used, limits.storageMb.limit, "mb")}
            />
          </dl>
        )}
        {!rights.add ? null : room ? (
          <FileUpload
            prompt={t("files.drop")}
            rules={t("files.rules", { size: size(maxBytes) })}
            accept={SOURCE_ACCEPT}
            maxBytes={maxBytes}
            multiple={false}
            items={busy ? [flow.item] : []}
            onFiles={(files) => {
              const [file] = files;
              if (file !== undefined) void adding.begin(file);
            }}
            onRemove={adding.cancel}
            removeLabel={(name) => t("files.cancel", { name })}
            tooBigText={() => t("why.tooLarge")}
            wrongTypeText={() => t("why.type")}
            formatSize={size}
            disabled={busy}
          />
        ) : (
          <p className="m-0 rounded-md border border-border bg-surface-2 p-3 text-sm">
            {t("files.full")}
          </p>
        )}
        {adding.problem === null || busy ? null : (
          <p className="m-0 text-sm text-danger" role="alert" data-testid="source-problem">
            {adding.problem}
          </p>
        )}
        {busy ? (
          <p className="m-0 text-sm text-muted" role="status">
            {flow.step === "adding" ? t("files.adding") : t("files.reading")}
          </p>
        ) : null}
        <SourceTable
          rows={rows}
          rights={rights}
          empty={t(rights.add ? "files.empty" : "files.emptyRead")}
        />
        {shared === null || shared.length === 0 ? null : (
          <section className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-semibold">{t("files.fromAgency")}</h3>
            <SourceTable
              rows={shared}
              rights={{ add: false, remove: false, share: false, download: false }}
              empty=""
            />
          </section>
        )}
      </CardContent>
      {flow.step === "confirm" ? (
        <AddSourceDialog
          name={flow.item.name}
          bytes={flow.item.size}
          pages={flow.pages}
          limits={flow.limits}
          canShare={rights.share}
          share={adding.shareNew}
          onShareChange={adding.setShareNew}
          onAccept={() => void adding.accept()}
          onCancel={adding.cancel}
        />
      ) : null}
    </Card>
  );
}

function Usage({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex flex-col rounded-md border border-border p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="m-0 text-sm font-semibold">{text}</dd>
    </div>
  );
}
