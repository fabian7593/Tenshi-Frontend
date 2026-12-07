/**
 * A very small markdown reader for the legal texts of a project (`content/legal/*.md`). It understands what a legal text
 * needs and nothing else: headings (`#`, `##`, `###`), paragraphs, lists (`-` or `1.`), a line (`---`), and inside a line
 * **bold**, *italic* and [links](https://example.com). It never produces HTML: it returns plain data that the page draws
 * with React, so a text can never inject markup or a script. Pure module.
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "link"; text: string; href: string };

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; content: Inline[] }
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "rule" };

/** Addresses a link may have: a page of this site, an https or http page, or an email. Anything else stays text. */
export function isSafeHref(href: string): boolean {
  if (/[\u0000- \\]/.test(href)) return false;
  if (href.startsWith("/")) return !href.startsWith("//");
  return /^(https?:\/\/|mailto:)[^\s]+$/i.test(href);
}

const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** The pieces of one line: plain text between the marks. */
export function inlineOf(line: string): Inline[] {
  const result: Inline[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    const at = match.index;
    if (at > last) result.push({ kind: "text", text: line.slice(last, at) });
    const [whole, bold, italic, label, href] = match;
    if (bold !== undefined) result.push({ kind: "bold", text: bold });
    else if (italic !== undefined) result.push({ kind: "italic", text: italic });
    else if (label !== undefined && href !== undefined && isSafeHref(href))
      result.push({ kind: "link", text: label, href });
    else result.push({ kind: "text", text: whole });
    last = at + whole.length;
  }
  if (last < line.length) result.push({ kind: "text", text: line.slice(last) });
  return result;
}

/**
 * The title of a text (its first `# heading`) and the blocks that follow it. Without a first heading the title is
 * `null` and all the blocks stay: the page then uses its own title.
 */
export function splitTitle(blocks: readonly Block[]): { title: string | null; rest: Block[] } {
  const [first, ...rest] = blocks;
  if (first?.kind !== "heading" || first.level !== 1) return { title: null, rest: [...blocks] };
  return { title: first.content.map((part) => part.text).join(""), rest };
}

const HEADING = /^(#{1,3})\s+(.+)$/;
const BULLET = /^\s*[-*]\s+(.+)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.+)$/;
const RULE = /^\s*(-{3,}|\*{3,})\s*$/;

/** The blocks of a text. A blank line ends a paragraph; the lines of one paragraph are joined by a space. */
export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const open: { paragraph: string[]; list: { ordered: boolean; items: Inline[][] } | null } = {
    paragraph: [],
    list: null,
  };

  const closeParagraph = () => {
    if (open.paragraph.length > 0)
      blocks.push({ kind: "paragraph", content: inlineOf(open.paragraph.join(" ")) });
    open.paragraph = [];
  };
  const closeList = () => {
    if (open.list !== null) blocks.push({ kind: "list", ...open.list });
    open.list = null;
  };

  for (const raw of source.replaceAll("\r\n", "\n").split("\n")) {
    const line = raw.trimEnd();
    if (line.trim() === "") {
      closeParagraph();
      closeList();
      continue;
    }
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (RULE.test(line)) {
      closeParagraph();
      closeList();
      blocks.push({ kind: "rule" });
    } else if (heading?.[1] !== undefined && heading[2] !== undefined) {
      closeParagraph();
      closeList();
      blocks.push({
        kind: "heading",
        level: heading[1].length as 1 | 2 | 3,
        content: inlineOf(heading[2]),
      });
    } else if (bullet?.[1] !== undefined || numbered?.[1] !== undefined) {
      closeParagraph();
      const ordered = bullet === null;
      if (open.list !== null && open.list.ordered !== ordered) closeList();
      open.list ??= { ordered, items: [] };
      open.list.items.push(inlineOf((bullet?.[1] ?? numbered?.[1]) as string));
    } else {
      closeList();
      open.paragraph.push(line.trim());
    }
  }
  closeParagraph();
  closeList();
  return blocks;
}
