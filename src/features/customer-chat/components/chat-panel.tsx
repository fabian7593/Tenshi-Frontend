"use client";

import { MessageCircle, SendHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, type KeyboardEvent, type Ref, type SyntheticEvent } from "react";
import { cn } from "@/components/ui";
import { DEFAULT_COLOR, EMAIL_MAX, colorOf, textOn } from "../rules";

/** One line of the conversation as the visitor reads it. */
export interface PanelTurn {
  id: string;
  from: "visitor" | "chat";
  text: string;
  /** A line of the chat that is not an answer (it does not know, it is paused): drawn softer. */
  note?: boolean;
}

export interface PanelLook {
  name: string | null;
  greeting: string | null;
  color: string | null;
  maxChars: number;
}

export interface PanelEmail {
  /** The chat offered to leave an email, and none was left yet. */
  offered: boolean;
  sent: boolean;
  value: string;
  error: string | null;
  pending: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** The visitor asks for a person after an answer: the field to leave an email shows. Without it (the preview) nothing is offered. */
  onOffer?: () => void;
}

export interface ChatPanelProps {
  look: PanelLook;
  turns: readonly PanelTurn[];
  draft: string;
  onDraft: (value: string) => void;
  onSend: () => void;
  writing: boolean;
  /** A line under the conversation when a question got no answer (too many, closed...). */
  problem: string | null;
  email: PanelEmail;
  /** Inside the frame of a website: the panel can close. */
  onClose?: () => void;
  /** The preview of the company page: nothing can be typed. */
  frozen?: boolean;
  inputRef?: Ref<HTMLTextAreaElement>;
  /** The level of its title: the page of a visitor has no other one; the preview is inside the page of the company. */
  heading?: "h1" | "h3";
  className?: string;
}

/**
 * The chat as a visitor sees it: the name of the company in its color, the conversation, the offer to leave an email and
 * the box to write. Plain: it holds no state of its own, so the page of the visitor and the preview of the company draw
 * the same thing.
 */
export function ChatPanel({
  look,
  turns,
  draft,
  onDraft,
  onSend,
  writing,
  problem,
  email,
  onClose,
  frozen = false,
  inputRef,
  heading: Heading = "h1",
  className,
}: ChatPanelProps) {
  const t = useTranslations("customerChat.visitor");
  const color = colorOf(look.color) ?? DEFAULT_COLOR;
  const ink = textOn(color);
  const titleId = useId();
  const emailId = useId();
  const bottom = useRef<HTMLDivElement>(null);
  const name = look.name ?? t("defaultName");
  const left = look.maxChars - draft.length;

  // The newest line stays in sight
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [turns.length, writing, email.offered, email.sent]);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (!frozen && !writing && draft.trim() !== "" && left >= 0) onSend();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift+Enter is a new line
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  return (
    <section
      aria-labelledby={titleId}
      className={cn("flex h-full min-h-0 flex-col overflow-hidden bg-surface text-text", className)}
      data-testid="chat-panel"
    >
      <header
        className="flex shrink-0 items-center gap-3 px-4 py-3"
        style={{ backgroundColor: color, color: ink }}
      >
        <MessageCircle className="size-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <Heading id={titleId} className="m-0 truncate text-base font-semibold">
            {name}
          </Heading>
          <p className="m-0 line-clamp-2 text-xs opacity-90">{t("subtitle")}</p>
        </div>
        {onClose === undefined ? null : (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ color: ink, outlineColor: ink }}
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        )}
      </header>

      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={t("conversation")}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
        data-testid="chat-log"
      >
        <Bubble from="chat" color={color} ink={ink}>
          {look.greeting ?? t("greeting", { name })}
        </Bubble>
        {turns.map((turn) => (
          <Bubble key={turn.id} from={turn.from} color={color} ink={ink} note={turn.note === true}>
            {turn.text}
          </Bubble>
        ))}
        {writing ? (
          <p role="status" className="m-0 text-sm text-muted" data-testid="chat-writing">
            {t("writing")}
          </p>
        ) : null}
        {email.offered && !email.sent ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!frozen) email.onSubmit();
            }}
            className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3"
            noValidate
            data-testid="chat-email"
          >
            <label htmlFor={emailId} className="text-sm font-medium">
              {t("email.label")}
            </label>
            <div className="flex gap-2">
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                inputMode="email"
                maxLength={EMAIL_MAX}
                value={email.value}
                disabled={frozen || email.pending}
                aria-invalid={email.error === null ? undefined : true}
                aria-describedby={email.error === null ? undefined : `${emailId}-error`}
                placeholder={t("email.placeholder")}
                onChange={(event) => {
                  email.onChange(event.target.value);
                }}
                className="h-10 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 text-sm"
              />
              <button
                type="submit"
                disabled={frozen || email.pending || email.value.trim() === ""}
                className="h-10 shrink-0 cursor-pointer rounded-md px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                style={{ backgroundColor: color, color: ink }}
              >
                {t("email.send")}
              </button>
            </div>
            {email.error === null ? (
              <p className="m-0 text-xs text-muted">{t("email.hint")}</p>
            ) : (
              <p id={`${emailId}-error`} role="alert" className="m-0 text-xs text-danger">
                {email.error}
              </p>
            )}
          </form>
        ) : null}
        {/* An answer may not be what the visitor needs: a person can always be asked for, without waiting for "I do not know" */}
        {!email.offered &&
        !email.sent &&
        !writing &&
        email.onOffer !== undefined &&
        turns.some((turn) => turn.from === "chat" && turn.note !== true) ? (
          <button
            type="button"
            onClick={email.onOffer}
            className="cursor-pointer self-start rounded-sm text-sm text-muted underline underline-offset-2 hover:text-text"
            data-testid="chat-ask-person"
          >
            {t("email.ask")}
          </button>
        ) : null}
        {email.sent ? (
          <p role="status" className="m-0 text-sm text-success" data-testid="chat-email-sent">
            {t("email.sent")}
          </p>
        ) : null}
        {problem === null ? null : (
          <p role="alert" className="m-0 text-sm text-danger">
            {problem}
          </p>
        )}
        <div ref={bottom} />
      </div>

      <form onSubmit={submit} className="shrink-0 border-t border-border p-3" noValidate>
        <div className="flex items-end gap-2">
          <label className="sr-only" htmlFor={`${titleId}-message`}>
            {t("message")}
          </label>
          <textarea
            id={`${titleId}-message`}
            ref={inputRef}
            rows={1}
            value={draft}
            disabled={frozen}
            placeholder={t("placeholder")}
            aria-invalid={left < 0 ? true : undefined}
            onChange={(event) => {
              onDraft(event.target.value);
            }}
            onKeyDown={onKeyDown}
            className="max-h-32 min-h-10 min-w-0 flex-1 resize-none rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            aria-label={t("send")}
            disabled={frozen || writing || draft.trim() === "" || left < 0}
            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: color, color: ink }}
          >
            <SendHorizontal className="size-5" aria-hidden="true" />
          </button>
        </div>
        <p className="m-0 mt-2 flex justify-between gap-2 text-xs text-muted">
          <span>{t("disclaimer")}</span>
          {left < 50 ? (
            <span className={left < 0 ? "text-danger" : undefined} aria-live="polite">
              {t("left", { count: left })}
            </span>
          ) : null}
        </p>
      </form>
    </section>
  );
}

function Bubble({
  from,
  color,
  ink,
  note = false,
  children,
}: {
  from: "visitor" | "chat";
  color: string;
  ink: string;
  note?: boolean;
  children: string;
}) {
  const t = useTranslations("customerChat.visitor");
  const mine = from === "visitor";
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <p
        className={cn(
          "m-0 max-w-[85%] rounded-lg px-3 py-2 text-sm break-words whitespace-pre-wrap",
          mine ? "" : note ? "border border-border bg-surface text-muted" : "bg-surface-2",
        )}
        style={mine ? { backgroundColor: color, color: ink } : undefined}
      >
        <span className="sr-only">{mine ? t("you") : t("them")}: </span>
        {children}
      </p>
    </div>
  );
}

/** The round button of the frame of a website, before the visitor opens the chat. */
export function Launcher({
  look,
  onOpen,
}: {
  look: Pick<PanelLook, "name" | "color">;
  onOpen: () => void;
}) {
  const t = useTranslations("customerChat.visitor");
  const color = colorOf(look.color) ?? DEFAULT_COLOR;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("open", { name: look.name ?? t("defaultName") })}
      className="fixed end-3 bottom-3 flex size-14 cursor-pointer items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ backgroundColor: color, color: textOn(color), outlineColor: color }}
      data-testid="chat-launcher"
    >
      <MessageCircle className="size-7" aria-hidden="true" />
    </button>
  );
}
