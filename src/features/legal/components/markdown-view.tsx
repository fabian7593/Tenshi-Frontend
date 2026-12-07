import type { ReactNode } from "react";
import type { Block, Inline } from "../markdown";

/** Draws the blocks of a legal text with the type of the design system. No HTML from the text ever reaches the page. */

function InlineView({ parts }: { parts: readonly Inline[] }) {
  return (
    <>
      {parts.map((part, index) => {
        switch (part.kind) {
          case "bold":
            return <strong key={index}>{part.text}</strong>;
          case "italic":
            return <em key={index}>{part.text}</em>;
          case "link":
            return (
              <a
                key={index}
                href={part.href}
                className="underline underline-offset-4 hover:text-accent"
                {...(part.href.startsWith("/") ? {} : { rel: "noreferrer noopener" })}
              >
                {part.text}
              </a>
            );
          case "text":
            return <span key={index}>{part.text}</span>;
        }
      })}
    </>
  );
}

function BlockView({ block }: { block: Block }): ReactNode {
  switch (block.kind) {
    case "heading":
      return block.level === 1 ? (
        <h2 className="font-display text-2xl font-bold">
          <InlineView parts={block.content} />
        </h2>
      ) : block.level === 2 ? (
        // The page title is the h1: the sections of the text are h2 and their parts h3, with no level skipped
        <h2 className="mt-3 text-lg font-semibold">
          <InlineView parts={block.content} />
        </h2>
      ) : (
        <h3 className="mt-2 text-base font-semibold">
          <InlineView parts={block.content} />
        </h3>
      );
    case "paragraph":
      return (
        <p className="m-0 leading-relaxed">
          <InlineView parts={block.content} />
        </p>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag
          className={`m-0 flex flex-col gap-1 ps-6 leading-relaxed ${block.ordered ? "list-decimal" : "list-disc"}`}
        >
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineView parts={item} />
            </li>
          ))}
        </Tag>
      );
    }
    case "rule":
      return <hr className="border-border" />;
  }
}

/** The blocks of a legal text (the page takes the first `#` as its own title, so a `#` inside is drawn as a `h2`). */
export function MarkdownView({ blocks }: { blocks: readonly Block[] }) {
  return (
    <div className="flex flex-col gap-4 text-[15px] text-text">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}
