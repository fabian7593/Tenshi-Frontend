"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import {
  attachExtractedAction,
  attachmentsAction,
  removeAttachmentAction,
  saveAttachmentAction,
} from "../actions/attachments";
import { extractionAction, sourceLimitsAction } from "../actions/sources";
import { attachmentPending, type ChatAttachment } from "../chat-rules";
import {
  extractionProblem,
  fileKindOf,
  HEAD_BYTES,
  looksLikeItsName,
  type FailReason,
} from "../sources-rules";

/** How often a file being read is asked about, and how many times at most (about two minutes). */
const POLL_MS = 1500;
const POLL_LIMIT = 80;
/** How often the chat asks whether its attachments are ready. */
const STATUS_MS = 2000;
const ROUTE = "/ai/chat/attachments";

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** A file that costs credits to prepare waits for the person to accept it. */
export interface CostToAccept {
  name: string;
  credits: number;
  go: () => void;
}

type Attached = { ok: true; conversationId: string; attachment: ChatAttachment };

/**
 * The files attached to a conversation (P7): attach one (a text file through the route of the web; a PDF or a Word file
 * uploaded, its text read by the queue, then attached), see it become ready, remove it, or "Save in the sources". Without
 * a conversation yet, the first file makes one ([onConversation] gives it its address). What preparing a file costs is
 * asked before attaching it, and only a cost above 0 waits for the person.
 */
export function useChatAttachments({
  conversationId,
  initial,
  onConversation,
}: {
  conversationId: string | null;
  initial: readonly ChatAttachment[];
  onConversation: (id: string, title: string) => void;
}) {
  const t = useTranslations("ai.chat.attach");
  const why = useTranslations("ai.sources.why");
  const errors = useErrorText();
  const [list, setList] = useState<readonly ChatAttachment[]>(initial);
  const [adding, setAdding] = useState<string | null>(null);
  const [cost, setCost] = useState<CostToAccept | null>(null);
  const [working, setWorking] = useState<number | null>(null);
  // The conversation the next file goes to: the page's, or the one the first file made (before the page knows it)
  const current = useRef(conversationId);
  useEffect(() => {
    if (conversationId !== null) current.current = conversationId;
  }, [conversationId]);

  // While a file is being read the chat asks again, until it is ready or failed
  const pending = list.some(attachmentPending);
  useEffect(() => {
    if (!pending || conversationId === null) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      void attachmentsAction(conversationId).then((answer) => {
        if (alive && answer.ok === true) setList(answer.attachments);
      });
    }, STATUS_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [pending, conversationId, list]);

  const fail = (reason: FailReason | "full" | null, view?: ErrorView) => {
    setAdding(null);
    const title = reason === "full" ? t("full") : reason === null ? errors.text(view) : why(reason);
    toast({ tone: "danger", title });
  };

  /** A refusal of the route of the web, in words. */
  const BY_STATUS: Partial<Record<number, FailReason | "full">> = {
    415: "type",
    413: "tooLarge",
    409: "full",
  };
  const failedResponse = async (response: Response) => {
    const known = BY_STATUS[response.status];
    if (known !== undefined) {
      fail(known);
      return;
    }
    const read = (await response.json().catch(() => null)) as { view?: ErrorView } | null;
    fail(null, read?.view);
  };

  const attached = (answer: Attached, name: string) => {
    if (current.current === null) onConversation(answer.conversationId, name);
    current.current = answer.conversationId;
    setList((items) => [answer.attachment, ...items]);
    setAdding(null);
  };

  /** Preparing [chars] for the AI: free goes on at once; a cost waits for "Attach". */
  const afterCost = async (name: string, chars: number, go: () => Promise<void>) => {
    const limits = await sourceLimitsAction(chars);
    const credits = limits.ok === true ? (limits.limits.indexCredits ?? 0) : 0;
    if (credits <= 0) {
      await go();
      return;
    }
    setCost({ name, credits, go: () => void go() });
  };

  const sendText = async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    if (current.current !== null) body.append("conversationId", current.current);
    const response = await fetch(ROUTE, { method: "POST", body });
    if (!response.ok) {
      await failedResponse(response);
      return;
    }
    attached((await response.json()) as Attached, file.name);
  };

  const sendExtracted = async (name: string, extractionId: number) => {
    const answer = await attachExtractedAction(current.current, extractionId, name);
    if (answer.ok === true) attached(answer, name);
    else if (answer.view.reason === "attachments_full") fail("full");
    else fail(null, answer.view);
  };

  /** Uploads a PDF or a Word file and waits for its text. */
  const readFile = async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    const response = await fetch(ROUTE, { method: "POST", body });
    if (!response.ok) {
      await failedResponse(response);
      return;
    }
    const started = (await response.json()) as { extraction?: { id: number } };
    if (started.extraction === undefined) {
      fail(null);
      return;
    }
    const id = started.extraction.id;
    for (let round = 0; round < POLL_LIMIT; round += 1) {
      const answer = await extractionAction(id);
      if (answer.ok !== true) {
        fail(null, answer.error);
        return;
      }
      const { extraction } = answer;
      if (extraction.status === "completed" || extraction.status === "failed") {
        const problem = extractionProblem(extraction);
        if (problem !== null) fail(problem);
        else await afterCost(file.name, extraction.chars, () => sendExtracted(file.name, id));
        return;
      }
      await wait(POLL_MS);
    }
    fail(null);
  };

  const attach = async (file: File) => {
    const kind = fileKindOf(file.name);
    if (kind === null) {
      fail("type");
      return;
    }
    // An empty file, or a renamed program, is refused before it goes up (the same as in the sources)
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
    setAdding(file.name);
    if (kind === "extracted") {
      await readFile(file);
      return;
    }
    const text = (await file.text()).replace(/^﻿/, "").trim();
    if (text === "") fail("empty");
    else await afterCost(file.name, text.length, () => sendText(file));
  };

  const decline = () => {
    setCost(null);
    setAdding(null);
  };
  const accept = () => {
    if (cost === null) return;
    setCost(null);
    cost.go();
  };

  const remove = async (attachment: ChatAttachment) => {
    if (current.current === null) return;
    setWorking(attachment.id);
    const answer = await removeAttachmentAction(current.current, attachment.id);
    setWorking(null);
    if (answer.ok === true) setList((items) => items.filter((item) => item.id !== attachment.id));
    else toast({ tone: "danger", title: errors.text(answer.view) });
  };

  /** "Save in the sources": it leaves the conversation and the whole space reads it. */
  const save = async (attachment: ChatAttachment) => {
    if (current.current === null) return;
    setWorking(attachment.id);
    const answer = await saveAttachmentAction(current.current, attachment.id);
    setWorking(null);
    if (answer.ok === true) {
      setList((items) => items.filter((item) => item.id !== attachment.id));
      toast({ tone: "success", title: t("saved", { name: attachment.name }) });
    } else toast({ tone: "danger", title: errors.text(answer.view) });
  };

  return { list, adding, cost, working, attach, accept, decline, remove, save };
}
