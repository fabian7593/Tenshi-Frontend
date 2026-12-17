"use client";

import { useState } from "react";
import { toast } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveResponse } from "@/lib/save-file";
import { fileHref, type FileRef } from "../files-rules";

/** Downloads a file of the AI, and says why when it could not. */
export function useFileDownload() {
  const errors = useErrorText();
  const [downloading, setDownloading] = useState<number | null>(null);
  const download = async (file: FileRef) => {
    setDownloading(file.id);
    let failed: ErrorView | null = null;
    try {
      const response = await fetch(fileHref(file), { method: "POST" });
      if (response.ok) await saveResponse(response, file.name);
      else {
        const body = (await response.json().catch(() => null)) as { view?: ErrorView } | null;
        failed = body?.view ?? { kind: "unavailable" };
      }
    } catch {
      failed = { kind: "unavailable" };
    }
    setDownloading(null);
    if (failed !== null) toast({ tone: "danger", title: errors.text(failed) });
  };
  return { downloading, download };
}
