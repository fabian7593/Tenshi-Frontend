"use client";

import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { Button, Textarea } from "@/components/ui";
import { MESSAGE_MAX } from "../chat-rules";
import { useOfferedQuestion } from "../offered-question";

/**
 * Where the question is written. Enter sends it and Shift+Enter starts a new line (as in the big chats); while an answer
 * comes nothing more is sent ("Stop" is under the answer). [draft] puts a question back after a refusal, so nothing written
 * is lost.
 */
export function Composer({
  busy,
  disabled,
  draft,
  onSend,
}: {
  busy: boolean;
  disabled: boolean;
  draft: { text: string; at: number } | null;
  onSend: (message: string) => void;
}) {
  const t = useTranslations("ai.chat");
  const [text, setText] = useState("");
  const [seen, setSeen] = useState<number | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // On a slow phone the box is drawn before the page wakes up, and the person may already write in it: those words are
  // taken when it wakes, or they would show in the box and Send would not see them
  useLayoutEffect(() => {
    const written = box.current?.value ?? "";
    if (written !== "") setText(written.slice(0, MESSAGE_MAX));
  }, []);
  // A question written in Ctrl+K waits here to be sent. The window it comes from gives the focus back when it closes
  useOfferedQuestion((question) => {
    setText(question.slice(0, MESSAGE_MAX));
    setTimeout(() => box.current?.focus(), 0);
  });
  // A question given back after a refusal: shown once, then it is the person's text again
  if (draft !== null && draft.at !== seen) {
    setSeen(draft.at);
    setText(draft.text);
  }
  const ready = text.trim() !== "" && !busy && !disabled;

  const send = () => {
    if (!ready) return;
    onSend(text.trim());
    setText("");
  };
  const onSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    send();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex items-end gap-2" data-testid="chat-composer">
      <Textarea
        ref={box}
        aria-label={t("placeholder")}
        placeholder={t("placeholder")}
        value={text}
        maxLength={MESSAGE_MAX}
        rows={2}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onKeyDown={onKeyDown}
        className="min-h-[2.75rem] flex-1 resize-none"
        data-testid="chat-input"
      />
      <Button type="submit" variant="primary" disabled={!ready} data-testid="chat-send">
        {t("send")}
      </Button>
    </form>
  );
}
