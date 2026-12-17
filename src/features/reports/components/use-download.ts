"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "@/components/ui";
import { downloadReport, type DownloadRequest } from "../download";
import { useReportError } from "../use-report-error";

/** Downloads one file at a time and says why when it could not. */
export function useDownload() {
  const t = useTranslations("reports.download");
  const errorText = useReportError();
  const [busy, setBusy] = useState(false);
  const download = async (request: DownloadRequest) => {
    if (busy) return;
    setBusy(true);
    const failure = await downloadReport(request);
    setBusy(false);
    toast(
      failure === null
        ? { tone: "success", title: t("done") }
        : { tone: "danger", title: errorText(failure) },
    );
  };
  return { busy, download };
}
