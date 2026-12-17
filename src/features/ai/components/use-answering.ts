"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { conversationsAction, reloadConversationAction, stopAnswerAction } from "../actions/chat";
import type { ConversationRow, ConversationView } from "../chat-rules";

/** How often a conversation that answers is read, and its slowest pace (an answer of a local model may take minutes). */
const FIRST_WAIT_MS = 600;
const SLOWEST_WAIT_MS = 4000;
/** The list of the conversations is read more calmly: it only takes away the sign of the ones that ended. */
const LIST_WAIT_MS = 3000;
const LIST_SLOWEST_MS = 10_000;
/** How many times in a row the conversation may not be read (no network) before the screen gives up. */
const TRIES = 5;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** How the question ended: the conversation as it is now, "gone" (nothing was kept), or null (it could not be read). */
export type Followed = { conversation: ConversationView; available: number | null } | "gone" | null;

/**
 * 3.1.27: follows an answer nobody is reading live (the person left and came back, or the live answer broke): reads the
 * conversation until it answers no more. It never asks the model anything.
 */
export function useFollow() {
  const [following, setFollowing] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const follow = useCallback(async (id: string): Promise<Followed> => {
    setFollowing(true);
    let pause = FIRST_WAIT_MS;
    let failures = 0;
    let ended: Followed = null;
    while (alive.current && failures < TRIES) {
      const result = await reloadConversationAction(id);
      if (result.ok === true) {
        failures = 0;
        if (!result.conversation.answering) {
          ended = { conversation: result.conversation, available: result.available };
          break;
        }
      } else if (result.view.kind === "notFound") {
        ended = "gone";
        break;
      } else failures += 1;
      await wait(pause);
      pause = Math.min(SLOWEST_WAIT_MS, pause * 1.5);
    }
    setFollowing(false);
    return ended;
  }, []);
  return { following, follow, alive, stopFollowed: stopAnswerAction };
}

/**
 * 3.1.27: the list of the conversations, read again while one of them (other than [live], the one this screen asked)
 * answers a question: its sign goes away when the answer is there.
 */
export function useAnsweringRows(
  rows: readonly ConversationRow[],
  live: string | null,
  onRows: (rows: ConversationRow[]) => void,
) {
  const waiting = rows.some((row) => row.answering && row.id !== live);
  const latest = useRef(onRows);
  useEffect(() => {
    latest.current = onRows;
  }, [onRows]);
  useEffect(() => {
    if (!waiting) return;
    let timer = 0;
    let pause = LIST_WAIT_MS;
    let current = true;
    const again = () => {
      timer = window.setTimeout(() => {
        void conversationsAction().then((result) => {
          if (!current) return;
          if (result.ok === true) latest.current(result.rows);
          pause = Math.min(LIST_SLOWEST_MS, pause + 1000);
          again();
        });
      }, pause);
    };
    again();
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [waiting]);
}
