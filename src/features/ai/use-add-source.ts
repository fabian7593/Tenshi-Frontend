"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast, type UploadItem } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { trackFetch } from "@/features/uploads";
import {
  addExtractedAction,
  extractionAction,
  shareSourceAction,
  sourceLimitsAction,
} from "./actions/sources";
import {
  extractionProblem,
  fileKindOf,
  HEAD_BYTES,
  looksLikeItsName,
  pagesOf,
  type FailReason,
  type SourceLimits,
  type SourceRow,
} from "./sources-rules";

/** How a file reaches the sources: a text file is sent as it is, a PDF or Word file once its text was extracted. */
export type SourceInput = { file: File } | { extractionId: number };

/** A file on its way: read, uploaded and extracted, waiting for the person to accept its cost, then added. */
export type AddFlow =
  | { step: "idle" }
  | { step: "reading"; item: UploadItem }
  | {
      step: "confirm";
      item: UploadItem;
      pages: number;
      chars: number;
      limits: SourceLimits;
      source: SourceInput;
    }
  | { step: "adding"; item: UploadItem };

/** How often a file being read is asked about, and how many times at most (about two minutes). */
const POLL_MS = 1500;
const POLL_LIMIT = 80;
const UPLOAD_ROUTE = "/ai/sources/upload";

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const upload = (file: File): Promise<Response> => {
  const body = new FormData();
  body.append("file", file);
  // The upload tray shows it while it goes up (spec 130, d5)
  return trackFetch(file, fetch(UPLOAD_ROUTE, { method: "POST", body }));
};

/**
 * Adding one file to the sources (P6): a text file is counted here; a PDF or a Word file goes up through the web and
 * its text is read by the queue. Then the limits of the plan and the cost of preparing it are asked, and the file is
 * added only when the person accepts them. An agency may share it with its clients on the way.
 */
export function useAddSource(canShare: boolean) {
  const t = useTranslations("ai.sources");
  const router = useRouter();
  const errors = useErrorText();
  const [flow, setFlow] = useState<AddFlow>({ step: "idle" });
  const [shareNew, setShareNew] = useState(false);
  /** What went wrong with the last file: it stays beside the box until the next one, not in a notice that goes away. */
  const [problem, setProblem] = useState<string | null>(null);
  const cancelled = useRef(false);
  const stopped = () => cancelled.current;
  const named = useRef("");

  const fail = (reason: FailReason | null, view?: ErrorView) => {
    setFlow({ step: "idle" });
    const why = reason === null ? errors.text(view) : t(`why.${reason}`);
    setProblem(t("files.failed", { name: named.current, why }));
  };

  const failedUpload = async (response: Response) => {
    if (response.status === 415) {
      fail("type");
      return;
    }
    if (response.status === 413) {
      fail("tooLarge");
      return;
    }
    const read = (await response.json().catch(() => null)) as { view?: ErrorView } | null;
    fail(null, read?.view);
  };

  const offer = async (item: UploadItem, chars: number, pages: number, source: SourceInput) => {
    const answer = await sourceLimitsAction(chars);
    if (stopped()) return;
    if (!answer.ok) {
      fail(null, answer.error);
      return;
    }
    if (chars > answer.limits.maxDocumentChars) {
      fail("tooLarge");
      return;
    }
    setShareNew(false);
    setFlow({ step: "confirm", item, pages, chars, limits: answer.limits, source });
  };

  /** Waits for the text of an uploaded PDF or Word file, then offers it. */
  const extracted = async (item: UploadItem, id: number) => {
    for (let round = 0; round < POLL_LIMIT; round += 1) {
      if (stopped()) return;
      const answer = await extractionAction(id);
      if (!answer.ok) {
        fail(null, answer.error);
        return;
      }
      const { extraction } = answer;
      if (extraction.status === "completed" || extraction.status === "failed") {
        const problem = extractionProblem(extraction);
        if (problem !== null) {
          fail(problem);
          return;
        }
        await offer(item, extraction.chars, pagesOf(extraction.chars), {
          extractionId: id,
        });
        return;
      }
      await wait(POLL_MS);
    }
    fail(null);
  };

  const begin = async (file: File) => {
    named.current = file.name;
    setProblem(null);
    const kind = fileKindOf(file.name);
    if (kind === null) {
      fail("type");
      return;
    }
    if (file.size === 0) {
      fail("empty");
      return;
    }
    if (kind === "extracted") {
      const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
      if (!looksLikeItsName(file.name, head)) {
        fail("notWhatItSays");
        return;
      }
    }
    cancelled.current = false;
    const item: UploadItem = {
      id: `${file.name}-${String(file.size)}`,
      name: file.name,
      size: file.size,
    };
    setFlow({ step: "reading", item });
    if (kind === "text") {
      const text = (await file.text()).replace(/^﻿/, "").trim();
      if (text === "") fail("empty");
      else await offer(item, text.length, pagesOf(text.length), { file });
      return;
    }
    const response = await upload(file);
    if (!response.ok) {
      await failedUpload(response);
      return;
    }
    const started = (await response.json()) as { extraction?: { id: number } };
    if (started.extraction === undefined) fail(null);
    else await extracted(item, started.extraction.id);
  };

  const accept = async () => {
    if (flow.step !== "confirm") return;
    const { item, source } = flow;
    setFlow({ step: "adding", item });
    let added: SourceRow | null = null;
    if ("file" in source) {
      const response = await upload(source.file);
      if (!response.ok) {
        await failedUpload(response);
        return;
      }
      added = ((await response.json()) as { added?: SourceRow }).added ?? null;
    } else {
      const answer = await addExtractedAction(source.extractionId);
      if (!answer.ok) {
        fail(null, answer.error);
        return;
      }
      added = answer.source;
    }
    if (added !== null && canShare && shareNew) await shareSourceAction(added.id, true);
    setFlow({ step: "idle" });
    toast({ tone: "success", title: t("added", { name: item.name }) });
    router.refresh();
  };

  const cancel = () => {
    cancelled.current = true;
    setFlow({ step: "idle" });
  };

  return { flow, begin, accept, cancel, shareNew, setShareNew, problem };
}
