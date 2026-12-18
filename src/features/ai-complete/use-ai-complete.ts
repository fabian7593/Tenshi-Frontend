"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import { announceCreditsChanged } from "@/lib/credits-changed";
import { completeFormAction } from "./actions/complete";
import {
  pendingFields,
  suggestedIn,
  suggestionsOf,
  without,
  type AiForm,
  type AiOffer,
  type AiTexts,
  type AiValue,
  type AiValues,
} from "./rules";

/** What came of the last thing that was asked. `same`: the form already says it; `done`: everything was decided. */
export type AiOutcome =
  | { kind: "failed"; view: ErrorView }
  | { kind: "same"; credits: number | null }
  | { kind: "ready"; credits: number | null }
  | { kind: "done"; accepted: boolean };

/** "Complete with AI" of a form: its state, and what the form and its pieces do with it. */
export interface AiCompletion {
  offer: AiOffer;
  form: AiForm | null;
  working: boolean;
  outcome: AiOutcome | null;
  /** The fields with a suggestion that nobody decided yet. While there is one, the form should not be saved. */
  pending: readonly string[];
  suggestions: AiValues;
  /** What the form has now, to show it beside what is suggested. */
  current: AiValues;
  ask: (description: string) => Promise<boolean>;
  /** Starts over: what was said about the last proposal goes away. */
  again: () => void;
  accept: (names: readonly string[]) => void;
  discard: (names: readonly string[]) => void;
  /** The suggested value of a field (in [language] when it has one text per language), or `undefined`. */
  suggested: (name: string, language?: string) => Exclude<AiValue, AiTexts> | undefined;
  /** The person wrote in a suggested field: what they write is theirs, and the suggestion goes away. */
  edited: (name: string, language?: string) => void;
}

const NONE: AiValues = {};

/**
 * The state of "Complete with AI" in any form. The suggestions are kept apart from the values of the form: they are shown in
 * its fields, marked, and go to the form ([onAccept]) only when the person accepts them. Nothing here saves.
 *
 * - [offer]: what the page read with `aiOfferOf(session, context, "<key>")`.
 * - [values]: what the form has now, by the names of the registered form; a field with one text per language is an object
 *   with a text for each one. What is written is kept unless the person asks to change it.
 */
export function useAiComplete({
  offer,
  values,
  onAccept,
}: {
  offer: AiOffer;
  values: AiValues;
  onAccept: (accepted: AiValues) => void;
}): AiCompletion {
  const form = offer?.kind === "on" ? offer.form : null;
  const [suggestions, setSuggestions] = useState<AiValues>(NONE);
  const [outcome, setOutcome] = useState<AiOutcome | null>(null);
  const [working, setWorking] = useState(false);
  const [took, setTook] = useState(false);
  // The answer takes a while and the form stays open: it is compared with what the form has when it arrives
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  }, [values]);
  const pending = useMemo(() => pendingFields(form, suggestions), [form, suggestions]);

  const ask = async (description: string): Promise<boolean> => {
    if (form === null || working) return false;
    setWorking(true);
    const result = await completeFormAction(form.key, description, latest.current).catch(() => ({
      ok: false as const,
      view: { kind: "unavailable" } as const,
    }));
    setWorking(false);
    if (!result.ok) {
      setOutcome({ kind: "failed", view: result.view });
      return false;
    }
    announceCreditsChanged();
    const next = suggestionsOf(result.proposal, latest.current);
    setSuggestions(next);
    setTook(false);
    setOutcome({
      kind: pendingFields(form, next).length === 0 ? "same" : "ready",
      credits: result.credits,
    });
    return true;
  };

  /** What is left after a decision; the last one ends the proposal. [used]: something of it is in the form now. */
  const settle = (rest: AiValues, used: boolean) => {
    setSuggestions(rest);
    if (used) setTook(true);
    if (pendingFields(form, rest).length === 0)
      setOutcome({ kind: "done", accepted: used || took });
  };
  const leaving = (names: readonly string[]) =>
    names.reduce((left, name) => without(left, name), suggestions);

  return {
    offer,
    form,
    working,
    outcome,
    pending,
    suggestions,
    current: values,
    ask,
    again: () => {
      setOutcome(null);
    },
    accept: (names) => {
      const taken = names.flatMap((name) => {
        const value = suggestions[name];
        return value === undefined ? [] : [[name, value] as const];
      });
      if (taken.length > 0) onAccept(Object.fromEntries(taken));
      settle(leaving(names), true);
    },
    discard: (names) => {
      settle(leaving(names), false);
    },
    suggested: (name, language) => suggestedIn(suggestions, name, language),
    edited: (name, language) => {
      if (suggestedIn(suggestions, name, language) === undefined) return;
      settle(without(suggestions, name, language), true);
    },
  };
}
