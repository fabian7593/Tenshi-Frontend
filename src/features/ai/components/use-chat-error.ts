"use client";

import { useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { SAME_QUESTION, STILL_ANSWERING } from "../answering-rules";
import { KNOWLEDGE_LOCKED, NOTHING_TO_USE, WEB_FAILED } from "../knowledge-rules";
import { TASK_UNAVAILABLE } from "../tasks-rules";

/** 4c: the refusals about what the chat uses, written by the chat (the shared errors do not know them). */
const KNOWLEDGE_REASONS: readonly string[] = [KNOWLEDGE_LOCKED, NOTHING_TO_USE, WEB_FAILED];

/** The text of a refusal of the chat: what it may use (4c), a task that counts on something off (5c), or the shared one. */
export function useChatError(): (view: ErrorView) => string {
  const t = useTranslations("ai.chat.knowledge.error");
  const chat = useTranslations("ai.chat");
  const tasks = useTranslations("ai.tasks");
  const errors = useErrorText();
  return (view) => {
    if (view.reason !== undefined && KNOWLEDGE_REASONS.includes(view.reason)) return t(view.reason);
    if (view.reason === SAME_QUESTION) return chat("sameQuestion");
    if (view.reason === STILL_ANSWERING) return chat("stillAnswering");
    return view.reason === TASK_UNAVAILABLE ? tasks("refused") : errors.text(view);
  };
}
