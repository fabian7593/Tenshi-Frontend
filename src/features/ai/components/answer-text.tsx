"use client";

import { Fragment } from "react";
import { blocksOf, inlineOf } from "../answer-blocks";
import { withCitations, type ChatCitation } from "../chat-rules";

/** One line of an answer: bold, code and the citations `[n]` of the sources it has, as small numbers with their title. */
function Line({ text, citations }: { text: string; citations: readonly ChatCitation[] }) {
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
            {withCitations(piece.text, numbers).map((part, at) => {
              if ("text" in part) return <Fragment key={at}>{part.text}</Fragment>;
              const source = citations.find((citation) => citation.n === part.cite);
              return (
                <sup
                  key={at}
                  className="mx-0.5 rounded bg-accent-soft px-1 text-[0.7em] font-semibold text-accent"
                  title={source?.title ?? source?.source ?? undefined}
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
  plain = false,
  cursor = false,
}: {
  text: string;
  citations?: readonly ChatCitation[];
  plain?: boolean;
  cursor?: boolean;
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
              <Line text={block.text} citations={citations} />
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
            >
              {block.items.map((item, at) => (
                <li key={at}>
                  <Line text={item} citations={citations} />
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
                <Line text={line} citations={citations} />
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
