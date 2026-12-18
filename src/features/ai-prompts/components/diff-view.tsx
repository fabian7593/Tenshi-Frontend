"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Button, cn } from "@/components/ui";
import { diffLines, foldSame, hasChanges, type DiffLine } from "../diff";

const SIGN = { same: " ", removed: "−", added: "+" } as const;
const ROW = {
  same: "",
  removed: "bg-danger/10",
  added: "bg-success/10",
} as const;
const MARK = {
  same: "",
  removed: "rounded-sm bg-danger/25 no-underline text-text",
  added: "rounded-sm bg-success/25 no-underline text-text",
} as const;

function Line({ line }: { line: DiffLine }) {
  const t = useTranslations("aiPrompts.diff");
  const Mark = line.kind === "removed" ? "del" : "ins";
  return (
    <li className={cn("flex gap-2 px-3 py-0.5", ROW[line.kind])} data-kind={line.kind}>
      <span className="w-3 shrink-0 select-none text-muted" aria-hidden="true">
        {SIGN[line.kind]}
      </span>
      {/* An empty line keeps its height */}
      <span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {line.kind === "same" ? null : <span className="sr-only">{t(line.kind)} </span>}
        {line.pieces.map((piece, index) =>
          piece.changed ? (
            <Mark key={index} className={MARK[line.kind]}>
              {piece.text}
            </Mark>
          ) : (
            <span key={index}>{piece.text === "" ? " " : piece.text}</span>
          ),
        )}
      </span>
    </li>
  );
}

/** What changed from one text to the other, line by line, as the tools of code show it. */
export function DiffView({ before, after }: { before: string; after: string }) {
  const t = useTranslations("aiPrompts.diff");
  const lines = useMemo(() => diffLines(before, after), [before, after]);
  const rows = useMemo(() => foldSame(lines), [lines]);
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  if (!hasChanges(lines)) return <p className="m-0 text-sm text-muted">{t("none")}</p>;
  return (
    <ol
      className="m-0 list-none rounded-md border border-border bg-surface-2 p-0 py-2 font-mono text-[13px] leading-6"
      aria-label={t("label")}
      data-testid="prompt-diff"
    >
      {rows.map((row, index) =>
        row.kind !== "gap" ? (
          <Line key={index} line={row} />
        ) : opened.has(index) ? (
          row.lines.map((line, place) => <Line key={`${index}-${place}`} line={line} />)
        ) : (
          <li key={index} className="px-1">
            <Button
              variant="ghost"
              size="sm"
              className="min-h-10 font-sans"
              onClick={() => {
                setOpened(new Set([...opened, index]));
              }}
            >
              {t("gap", { count: row.lines.length })}
            </Button>
          </li>
        ),
      )}
    </ol>
  );
}
