"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { announceCreditsChanged } from "@/lib/credits-changed";
import { draftQueryAction, runQueryAction } from "../actions/reports";
import { queryReady } from "../query-rules";
import type { ReportQuery, ReportResult } from "../rules";
import { useReportError } from "../use-report-error";

/** The wait after the last change by hand, so typing a value asks once. */
const PAUSE_MS = 400;

/**
 * The query of a chart being made and its answer. `change` runs it again after a change by hand and `ask` has the AI write
 * it (or change it). Only the last thing asked counts: an older answer that comes late is dropped. `fresh` says whether the
 * answer on the screen is the one of the query, so a query that failed is never saved.
 */
export function useChartQuery({
  initial,
  question,
  onAsked,
}: {
  initial: ReportQuery | null;
  /** A question to ask as soon as it opens ("" for none). */
  question: string;
  /** The AI wrote a query: the box is emptied. */
  onAsked: () => void;
}) {
  const t = useTranslations("reports.chart.reason");
  const errorText = useReportError();
  const [query, setQuery] = useState(initial);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [fresh, setFresh] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"asking" | "running" | null>(
    question !== "" || (initial !== null && queryReady(initial)) ? "running" : null,
  );
  const turn = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const begin = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    turn.current += 1;
    return turn.current;
  };

  const run = async (next: ReportQuery) => {
    const mine = begin();
    setBusy("running");
    const answer = await runQueryAction(next);
    if (mine !== turn.current) return;
    setBusy(null);
    if (answer.ok === true) {
      setResult(answer.value);
      setFresh(true);
      setNotice(null);
    } else setNotice(errorText(answer.view));
  };
  const change = (next: ReportQuery) => {
    begin();
    setBusy(null);
    setQuery(next);
    setFresh(false);
    if (queryReady(next)) timer.current = setTimeout(() => void run(next), PAUSE_MS);
  };
  const ask = async (text: string) => {
    const asked = text.trim();
    if (asked === "" || busy === "asking") return;
    const mine = begin();
    setBusy("asking");
    setNotice(null);
    const answer = await draftQueryAction(asked, query);
    announceCreditsChanged();
    if (mine !== turn.current) return;
    setBusy(null);
    if (answer.ok !== true) setNotice(errorText(answer.view));
    else if (answer.value.result === null) setNotice(t(answer.value.reason ?? "not_understood"));
    else {
      setResult(answer.value.result);
      setQuery(answer.value.result.query);
      setFresh(true);
      onAsked();
    }
  };

  // When it opens: the question it came with is asked, or the chart being changed is drawn
  useEffect(() => {
    const start = setTimeout(() => {
      if (question !== "") void ask(question);
      else if (initial !== null && queryReady(initial)) void run(initial);
    }, 0);
    return () => {
      clearTimeout(start);
      if (timer.current !== null) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { query, result, fresh, busy, notice, setNotice, change, ask };
}
