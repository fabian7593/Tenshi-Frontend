"use client";

import { Fragment } from "react";
import { blocksOf, inlineOf } from "../answer-blocks";
import { withCitations, type ChatCitation } from "../chat-rules";

/** Opens the passage a citation `[n]` read (P8). */
type OnCite = ((n: number) => void) | undefined;

/**
 * One line of an answer: bold, code and the citations `[n]` of the sources it has, as small numbers with their title;
 * with [onCite] each number is a button that opens its passage.
 */
function Line({
  text,
  citations,
  numbered,
  onCite,
}: {
  text: string;
  citations: readonly ChatCitation[];
  numbered: boolean;
  onCite: OnCite;
}) {
  const numbers = citations.map((citation) => citation.n);
  return (
    <>
      {inlineOf(text).map((piece, index) => {
        if ("bold" in piece) return <strong key={index}>{piece.bold}</strong>;
        if ("code" in piece)
          return (
            <code key={index} className="rounded bg-surface-2 px-1 font-mono text-[0.9em]">
              {piece.code}
            </code>
          );
        return (
          <Fragment key={index}>
            {withCitations(piece.text, numbers, numbered).map((part, at) => {
              if ("text" in part) return <Fragment key={at}>{part.text}</Fragment>;
              const source = citations.find((citation) => citation.n === part.cite);
              const name = source?.title ?? source?.source ?? undefined;
              if (onCite !== undefined)
                return (
                  <button
                    key={at}
                    type="button"
                    onClick={() => {
                      onCite(part.cite);
                    }}
                    aria-label={
                      name === undefined ? String(part.cite) : `${String(part.cite)}: ${name}`
                    }
                    className="mx-0.5 inline-flex min-h-5 min-w-5 -translate-y-1 items-center justify-center rounded bg-accent-soft px-1 align-baseline text-[0.7em] font-semibold text-accent hover:bg-accent hover:text-accent-contrast focus-visible:outline-2 focus-visible:outline-accent"
                    data-testid="chat-cite"
                  >
                    {part.cite}
                  </button>
                );
              return (
                <sup
                  key={at}
                  className="mx-0.5 rounded bg-accent-soft px-1 text-[0.7em] font-semibold text-accent"
                  title={name}
                  data-testid="chat-cite"
                >
                  {part.cite}
                </sup>
              );
            })}
          </Fragment>
        );
      })}
    </>
  );
}

/**
 * The text of a message: for an answer, the Markdown a model writes (paragraphs, lists, headings, code, bold) drawn with
 * React, never as HTML; for a question, the text as the person wrote it. While the answer comes, [cursor] shows it is
 * still writing.
 */
export function AnswerText({
  text,
  citations = [],
  numbered = false,
  plain = false,
  cursor = false,
  onCite,
}: {
  text: string;
  citations?: readonly ChatCitation[];
  /** The answer read numbered sources: a marker `[n]` that points to none is left out */
  numbered?: boolean;
  plain?: boolean;
  cursor?: boolean;
  onCite?: (n: number) => void;
}) {
  const caret = cursor ? (
    <span
      className="ms-0.5 inline-block h-4 w-1.5 animate-pulse bg-current align-text-bottom"
      aria-hidden
    />
  ) : null;
  if (plain) return <p className="m-0 whitespace-pre-wrap break-words">{text}</p>;
  const blocks = blocksOf(text);
  // The caret goes at the end of the last block, where the next word will be written
  const tail = (index: number) => (index === blocks.length - 1 ? caret : null);
  return (
    <div className="flex flex-col gap-2 break-words">
      {blocks.map((block, index) => {
        if (block.kind === "heading")
          return (
            <p key={index} className="m-0 font-semibold">
              <Line text={block.text} citations={citations} numbered={numbered} onCite={onCite} />
              {tail(index)}
            </p>
          );
        if (block.kind === "code")
          return (
            <pre
              key={index}
              className="m-0 overflow-x-auto rounded-md bg-surface-2 p-3 font-mono text-sm"
            >
              {block.text}
              {tail(index)}
            </pre>
          );
        if (block.kind === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List
              key={index}
              className={`m-0 ps-5 ${block.ordered ? "list-decimal" : "list-disc"}`}
              {...(block.ordered && block.start !== undefined ? { start: block.start } : {})}
            >
              {block.items.map((item, at) => (
                <li key={at}>
                  <Line text={item} citations={citations} numbered={numbered} onCite={onCite} />
                  {at === block.items.length - 1 ? tail(index) : null}
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={index} className="m-0">
            {block.lines.map((line, at) => (
              <Fragment key={at}>
                {at > 0 ? <br /> : null}
                <Line text={line} citations={citations} numbered={numbered} onCite={onCite} />
              </Fragment>
            ))}
            {tail(index)}
          </p>
        );
      })}
      {blocks.length === 0 ? <p className="m-0">{caret}</p> : null}
    </div>
  );
}
