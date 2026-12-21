"use client";

import { Brain } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Button, toast } from "@/components/ui";
import Link from "@/components/ui/link";
import {
  addMemoryAction,
  answerMemoryAction,
  deleteMemoryAction,
  setMyMemoryAction,
} from "../actions";
import { MEMORY_HREF, saysSomething, type AnswerMemory } from "../memory-rules";
import { useChatMemory } from "./chat-memory";
import { useMemoryText } from "./use-memory-text";

/** How often the chat asks what the automatic mode kept, and for how long at most (it is a small call in a queue). */
const POLL_MS = 2000;
const MOST_TRIES = 15;
/** Without the settings of the page (a shared conversation), the limit the backend uses by default. */
const DEFAULT_MAX_CHARS = 300;

type Saved = AnswerMemory["saved"][number];

const merged = (now: readonly Saved[], more: readonly Saved[]): Saved[] => [
  ...now,
  ...more.filter((item) => now.every((one) => one.id !== item.id)),
];

/**
 * Under an answer of the chat: what the memory kept ("Remembered: …" with "Undo"), why it did not keep what the person
 * asked, and in the automatic mode, "Looking for something to remember…" until the backend has looked at the answer
 * (then what it kept and what it cost). Nothing when there is nothing to say. With the memory of the person off, the
 * button that turns it on and keeps what they asked. An answer of the memory itself already says what it kept or why
 * not: only its button is here.
 */
export function RememberedLine({
  memory,
  conversationId = null,
  messageId,
}: {
  memory: AnswerMemory;
  conversationId?: string | null;
  /** The answer, to ask what the automatic mode kept from it. */
  messageId: number | null;
}) {
  const t = useTranslations("aiMemory.chat");
  const chat = useChatMemory();
  const texts = useMemoryText(chat?.settings.maxChars ?? DEFAULT_MAX_CHARS);
  const [state, setState] = useState(memory);
  const [undone, setUndone] = useState<readonly number[]>([]);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!state.pending || messageId === null) return;
    let stopped = false;
    let tries = 0;
    let timer: number | undefined;
    const look = async () => {
      tries += 1;
      const result = await answerMemoryAction(messageId);
      if (stopped) return;
      if (result.ok === true && !result.value.pending) {
        const { saved, credits } = result.value;
        setState((now) => ({ ...now, pending: false, saved: merged(now.saved, saved), credits }));
      } else if (result.ok !== true || tries >= MOST_TRIES) {
        // It could not be read, or it takes too long: the list of the account says what was kept
        setState((now) => ({ ...now, pending: false }));
      } else timer = window.setTimeout(() => void look(), POLL_MS);
    };
    timer = window.setTimeout(() => void look(), POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [state.pending, messageId]);

  if (!saysSomething(state)) return null;
  const undo = (item: Saved) => {
    start(async () => {
      const result = await deleteMemoryAction(item.id);
      if (result.ok === true) setUndone((now) => [...now, item.id]);
      else toast({ title: texts.ofError(result.view), tone: "danger" });
    });
  };
  const turnOn = (text: string) => {
    start(async () => {
      const turned = await setMyMemoryAction(true);
      if (turned.ok === true) chat?.turnedOn();
      const kept =
        turned.ok === true ? await addMemoryAction({ text, conversationId, messageId }) : turned;
      if (kept.ok !== true) {
        toast({ title: texts.ofError(kept.view), tone: "danger" });
        return;
      }
      const { id, text: written } = kept.value;
      // The answer said why it was not kept: from now on the line says what is kept
      setState((now) => ({
        ...now,
        refused: null,
        asked: null,
        only: false,
        saved: merged(now.saved, [{ id, text: written }]),
      }));
    });
  };
  return (
    <div className="flex flex-col gap-0.5 text-xs text-muted" data-testid="chat-memory">
      {state.forgotten === null ? null : (
        <p className="m-0" data-testid="chat-memory-undone">
          {t("undone", { text: state.forgotten })}
        </p>
      )}
      {state.saved.map((item) =>
        undone.includes(item.id) ? (
          <p key={item.id} className="m-0" data-testid="chat-memory-undone">
            {t("undone", { text: item.text })}
          </p>
        ) : (
          <p
            key={item.id}
            className="m-0 flex flex-wrap items-center gap-x-1.5"
            data-testid="chat-memory-saved"
          >
            <Brain className="size-3.5 shrink-0" aria-hidden />
            {state.only ? (
              <ManageLink />
            ) : (
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {t("remembered", { text: item.text })}
              </span>
            )}
            {state.known ? null : (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => {
                  undo(item);
                }}
                data-testid="chat-memory-undo"
              >
                {t("undo")}
              </Button>
            )}
          </p>
        ),
      )}
      {state.credits > 0 ? (
        <p className="m-0" data-testid="chat-memory-cost">
          {t("cost", { count: state.credits })}
        </p>
      ) : null}
      {state.pending ? (
        <p className="m-0 flex items-center gap-1.5" role="status">
          <Brain className="size-3.5 shrink-0 animate-pulse" aria-hidden />
          {t("looking")}
        </p>
      ) : null}
      {state.refused === null ? null : (
        <Refused
          reason={state.only ? null : texts.refusal(state.refused)}
          full={state.refused === "full"}
          asked={chat === null ? null : state.asked}
          pending={pending}
          onTurnOn={turnOn}
        />
      )}
    </div>
  );
}

/** Why it was not kept ([reason] null: the answer already says it) and what solves it, when something does. */
function Refused({
  reason,
  full,
  asked,
  pending,
  onTurnOn,
}: {
  reason: string | null;
  /** The list is full: something has to be deleted there. */
  full: boolean;
  /** What to keep once the person turns their memory on; null when that does not solve it. */
  asked: string | null;
  pending: boolean;
  onTurnOn: (text: string) => void;
}) {
  const t = useTranslations("aiMemory.chat");
  if (reason === null && !full && asked === null) return null;
  return (
    <div className="flex flex-col items-start gap-1.5" data-testid="chat-memory-refused">
      {reason === null ? null : <p className="m-0">{t("notKept", { reason })}</p>}
      {full ? <ManageLink /> : null}
      {asked === null ? null : (
        <Button
          variant="secondary"
          size="sm"
          loading={pending}
          onClick={() => {
            onTurnOn(asked);
          }}
          data-testid="chat-memory-turn-on"
        >
          <Brain aria-hidden />
          {t("turnOn")}
        </Button>
      )}
    </div>
  );
}

function ManageLink() {
  const t = useTranslations("aiMemory.chat");
  return (
    <Link href={MEMORY_HREF} className="text-accent underline">
      {t("manage")}
    </Link>
  );
}
