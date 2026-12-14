"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Dialog, IconButton, RadioGroup, Textarea, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { feedbackAction } from "../actions/chat";
import type { ChatFeedback } from "../chat-rules";

/** The reasons of a "not useful" and the longest comment (`GET /ai/feedback/options`). */
export interface FeedbackOptions {
  reasons: readonly string[];
  maxComment: number;
}

/**
 * "Useful" and "Not useful" of one answer. A "not useful" asks why (the reasons of the backend) and an optional comment;
 * pressing a vote again takes it back. Only the owner of the conversation votes; the backend decides again.
 */
export function FeedbackButtons({
  conversationId,
  messageId,
  initial,
  options,
}: {
  conversationId: string;
  messageId: number;
  initial: ChatFeedback | null;
  options: FeedbackOptions;
}) {
  const t = useTranslations("ai.chat");
  const errors = useErrorText();
  const [vote, setVote] = useState(initial);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState(options.reasons[0] ?? "other");
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();

  const save = (next: ChatFeedback | null, extra: { comment?: string } = {}) => {
    start(async () => {
      const body =
        next === null
          ? null
          : {
              useful: next.useful,
              ...(next.reason === null ? {} : { reason: next.reason }),
              ...extra,
            };
      const result = await feedbackAction(conversationId, messageId, body);
      if (result.ok === true) {
        setVote(next);
        setAsking(false);
        if (next !== null) toast({ title: t("thanks"), tone: "success" });
        return;
      }
      toast({ title: errors.text(result.view), tone: "danger" });
    });
  };
  const reasonText = (key: string) => (t.has(`reason.${key}`) ? t(`reason.${key}`) : key);

  return (
    <>
      <IconButton
        label={t("useful")}
        variant="ghost"
        aria-pressed={vote?.useful === true}
        disabled={pending}
        onClick={() => {
          save(vote?.useful === true ? null : { useful: true, reason: null });
        }}
        data-testid="chat-useful"
      >
        <ThumbsUp className={vote?.useful === true ? "fill-current" : undefined} aria-hidden />
      </IconButton>
      <IconButton
        label={t("notUseful")}
        variant="ghost"
        aria-pressed={vote?.useful === false}
        disabled={pending}
        onClick={() => {
          if (vote?.useful === false) save(null);
          else setAsking(true);
        }}
        data-testid="chat-not-useful"
      >
        <ThumbsDown className={vote?.useful === false ? "fill-current" : undefined} aria-hidden />
      </IconButton>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={t("feedbackTitle")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setAsking(false);
              }}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={pending}
              onClick={() => {
                const text = comment.trim();
                save({ useful: false, reason }, text === "" ? {} : { comment: text });
              }}
              data-testid="chat-feedback-send"
            >
              {t("feedbackSend")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <RadioGroup
            label={t("feedbackReason")}
            value={reason}
            onValueChange={setReason}
            options={options.reasons.map((key) => ({ value: key, label: reasonText(key) }))}
          />
          <label className="flex flex-col gap-1 text-sm">
            <span>{t("feedbackComment")}</span>
            <Textarea
              value={comment}
              maxLength={options.maxComment}
              rows={3}
              onChange={(event) => {
                setComment(event.target.value);
              }}
              data-testid="chat-feedback-comment"
            />
          </label>
        </div>
      </Dialog>
    </>
  );
}
