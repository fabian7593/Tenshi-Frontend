"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  visitorAskAction,
  visitorEmailAction,
  visitorHistoryAction,
  type VisitorProblem,
} from "../actions/visitor";
import { WIDGET_MESSAGE, type AnswerKind, type ChatTurn } from "../rules";
import { ChatPanel, Launcher, type PanelLook, type PanelTurn } from "./chat-panel";

export interface VisitorChatProps {
  /** Signed by the server: which chat, and where the page was opened. */
  ticket: string;
  chatKey: string;
  /** `embed`: in the frame of a website (it opens from its button); `page`: the page of the company itself. */
  mode: "embed" | "page";
  /** The website that holds the frame: the only one told when the chat opens or closes. */
  parentOrigin: string | null;
  look: PanelLook;
  language: string;
}

const storageKey = (chatKey: string) => `tenshi-customer-chat:${chatKey}`;

/** The token of the visitor in this browser; nothing when the browser keeps nothing (a private window, a frame). */
function readSession(chatKey: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(chatKey));
  } catch {
    return null;
  }
}

function keepSession(chatKey: string, session: string): void {
  try {
    window.localStorage.setItem(storageKey(chatKey), session);
  } catch {
    // Kept in memory only: a new visit starts a new conversation
  }
}

let counter = 0;
const nextId = () => `t${String(++counter)}`;

/**
 * The chat of a visitor of the website of a company (spec 130, 5.10): no account, no cookie of ours. The token of the
 * conversation stays in this browser, so the visitor finds it again on the next page of the website.
 */
export function VisitorChat({
  ticket,
  chatKey,
  mode,
  parentOrigin,
  look,
  language,
}: VisitorChatProps) {
  const t = useTranslations("customerChat.visitor");
  const [open, setOpen] = useState(mode === "page");
  const [turns, setTurns] = useState<PanelTurn[]>([]);
  const [session, setSession] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [offered, setOffered] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailPending, setEmailPending] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  const problemText = useCallback(
    (which: VisitorProblem): string => {
      switch (which) {
        case "closed":
          return t("problem.closed");
        case "tooMany":
          return t("problem.tooMany");
        case "tooLong":
          return t("problem.tooLong", { max: look.maxChars });
        case "invalidEmail":
          return t("email.invalid");
        case "noConversation":
          return t("problem.noConversation");
        default:
          return t("problem.unavailable");
      }
    },
    [t, look.maxChars],
  );

  /** The words of the chat for an answer that has no text of its own. */
  const lineOf = useCallback(
    (kind: AnswerKind | "question", text: string | null): PanelTurn => {
      if (text !== null && text !== "" && (kind === "answer" || kind === "out_of_bounds"))
        return { id: nextId(), from: "chat", text, note: kind !== "answer" };
      const words =
        kind === "unavailable"
          ? t("kind.unavailable")
          : kind === "limit"
            ? t("kind.limit")
            : kind === "out_of_bounds"
              ? t("kind.outOfBounds")
              : t("kind.unknown");
      return { id: nextId(), from: "chat", text: words, note: true };
    },
    [t],
  );

  // The conversation this browser already had with this chat
  useEffect(() => {
    const known = readSession(chatKey);
    if (known === null) return;
    void visitorHistoryAction(ticket, known).then((result) => {
      setSession(known);
      if (!result.ok) return;
      setTurns(
        result.value.turns.map((turn: ChatTurn) =>
          turn.role === "visitor"
            ? { id: nextId(), from: "visitor", text: turn.content }
            : lineOf(turn.kind === "question" ? "unknown" : turn.kind, turn.content),
        ),
      );
      setEmailSent(result.value.emailLeft);
    });
  }, [chatKey, ticket, lineOf]);

  // The website hears when the chat opens or closes, to make its frame bigger or smaller
  useEffect(() => {
    if (mode !== "embed" || parentOrigin === null) return;
    window.parent.postMessage({ type: WIDGET_MESSAGE, open }, parentOrigin);
    if (open) input.current?.focus();
  }, [mode, open, parentOrigin]);

  useEffect(() => {
    if (mode !== "embed" || !open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [mode, open]);

  const send = () => {
    const message = draft.trim();
    if (message === "" || writing) return;
    setDraft("");
    setProblem(null);
    setTurns((previous) => [...previous, { id: nextId(), from: "visitor", text: message }]);
    setWriting(true);
    void visitorAskAction(ticket, session, message, language)
      .then((result) => {
        if (!result.ok) {
          setProblem(problemText(result.problem));
          return;
        }
        const reply = result.value;
        setSession(reply.session);
        keepSession(chatKey, reply.session);
        setTurns((previous) => [...previous, lineOf(reply.kind, reply.answer)]);
        if (reply.offerEmail) setOffered(true);
        if (reply.emailLeft) setEmailSent(true);
      })
      .catch(() => {
        setProblem(problemText("unavailable"));
      })
      .finally(() => {
        setWriting(false);
      });
  };

  const sendEmail = () => {
    if (session === null || emailPending) return;
    setEmailPending(true);
    setEmailError(null);
    void visitorEmailAction(ticket, session, email)
      .then((result) => {
        if (result.ok) {
          setEmailSent(true);
          return;
        }
        setEmailError(problemText(result.problem));
      })
      .catch(() => {
        setEmailError(problemText("unavailable"));
      })
      .finally(() => {
        setEmailPending(false);
      });
  };

  if (!open)
    return (
      <Launcher
        look={look}
        onOpen={() => {
          setOpen(true);
        }}
      />
    );
  return (
    <ChatPanel
      look={look}
      turns={turns}
      draft={draft}
      onDraft={setDraft}
      onSend={send}
      writing={writing}
      problem={problem}
      inputRef={input}
      className={
        mode === "embed"
          ? "h-dvh"
          : "h-dvh sm:h-[calc(100dvh-3rem)] sm:rounded-lg sm:border sm:border-border"
      }
      email={{
        offered,
        sent: emailSent,
        value: email,
        error: emailError,
        pending: emailPending,
        onChange: setEmail,
        onSubmit: sendEmail,
        onOffer: () => {
          setOffered(true);
        },
      }}
      {...(mode === "embed"
        ? {
            onClose: () => {
              setOpen(false);
            },
          }
        : {})}
    />
  );
}
