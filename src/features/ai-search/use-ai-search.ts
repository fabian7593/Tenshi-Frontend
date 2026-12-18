"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PaletteSearch } from "@/components/shell";
import { searchSetupAction } from "./actions/setup";
import { lookFor, type Looked } from "./look-for";
import { isQuestion, questionOf, WAIT_MS, type SearchSetup } from "./rules";

const NOTHING: ReadonlyMap<string, Looked> = new Map();

/** What is written in the palette, and what the AI has for it now. */
export interface Asked {
  /** As it was written, for the chat. */
  written: string;
  question: string;
  setup: SearchSetup;
  /** The row "Ask the AI" goes first only when it was already there with the last letter: it never pushes the others down. */
  first: boolean;
  /** `null`: nothing to look for; `looking`: it is on its way. */
  looked: Looked | "looking" | null;
}

/**
 * The state of the search of Ctrl+K. [scope] says who is signed in and in which company: what was read for another one is
 * never used. The setup is read when the palette opens, and each question waits for the person to stop writing; a new letter
 * stops the old search.
 */
export function useAiSearch(
  scope: string,
): Pick<PaletteSearch, "onOpen" | "onQuery"> & { asked: Asked | null } {
  const [read, setRead] = useState<{ scope: string; setup: SearchSetup } | null>(null);
  const [typed, setTyped] = useState({ written: "", question: "", first: false });
  const [answers, setAnswers] = useState(NOTHING);
  /** The scope whose setup was asked, and the one whose setup is here. */
  const requested = useRef<string | null>(null);
  const ready = useRef<string | null>(null);

  const onOpen = useCallback(() => {
    if (requested.current === scope) return;
    requested.current = scope;
    const keep = (setup: SearchSetup | null) => {
      if (requested.current !== scope) return;
      // Nothing came: the next time it is opened it is asked again
      if (setup === null) requested.current = null;
      else {
        ready.current = scope;
        setRead({ scope, setup });
      }
    };
    searchSetupAction().then(keep, () => {
      keep(null);
    });
  }, [scope]);

  const onQuery = useCallback(
    (written: string) => {
      const question = questionOf(written);
      setTyped({
        written: written.trim(),
        question: isQuestion(question) ? question : "",
        first: ready.current === scope,
      });
      // Starting again asks again: a file may have been added since
      if (question === "") setAnswers((now) => (now.size === 0 ? now : NOTHING));
    },
    [scope],
  );

  const setup = read?.scope === scope ? read.setup : null;
  const { question } = typed;
  const key = `${scope}\n${question}`;
  const answer = answers.get(key);
  const searches = setup?.search === "on" && question !== "";
  const pending = searches && answer === undefined;

  useEffect(() => {
    if (!pending) return;
    const stop = new AbortController();
    const wait = setTimeout(() => {
      void lookFor(question, stop.signal).then((looked) => {
        if (!stop.signal.aborted) setAnswers((now) => new Map(now).set(key, looked));
      });
    }, WAIT_MS);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [pending, question, key]);

  const asked = useMemo<Asked | null>(
    () =>
      setup === null || question === ""
        ? null
        : { ...typed, setup, looked: searches ? (answer ?? "looking") : null },
    [setup, typed, question, searches, answer],
  );
  return { onOpen, onQuery, asked };
}
