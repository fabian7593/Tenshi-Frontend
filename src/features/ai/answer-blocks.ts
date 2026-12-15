/**
 * The small part of Markdown the answers of a model use (paragraphs, lists, headings, code and bold), read into blocks the
 * chat draws with React: no HTML of the answer ever reaches the page. A fence of code that is still open (the answer is
 * still coming) is code up to the end. Pure.
 */

export type Inline = { text: string } | { bold: string } | { code: string };

export type Block =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "heading"; text: string }
  /** `start`: the number of the first item of a numbered list that does not start at 1 ("2. Tasks" after a list of points) */
  | { kind: "list"; ordered: boolean; items: string[]; start?: number }
  | { kind: "code"; text: string };

const FENCE = /^\s*```/;
const HEADING = /^#{1,6}\s+(.+)$/;
const BULLET = /^\s*[-*•]\s+(.+)$/;
const NUMBERED = /^\s*(\d{1,3})[.)]\s+(.+)$/;

/** The blocks of [text], in order. */
export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let code: string[] | null = null;
  const closeParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: "paragraph", lines: paragraph });
    paragraph = [];
  };
  const addItem = (ordered: boolean, item: string, start = 1) => {
    const last = blocks[blocks.length - 1];
    if (last?.kind === "list" && last.ordered === ordered) last.items.push(item);
    else blocks.push({ kind: "list", ordered, items: [item], ...(start === 1 ? {} : { start }) });
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (code !== null) {
      if (FENCE.test(line)) {
        blocks.push({ kind: "code", text: code.join("\n") });
        code = null;
      } else code.push(line);
      continue;
    }
    if (FENCE.test(line)) {
      closeParagraph();
      code = [];
      continue;
    }
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (line.trim() === "") closeParagraph();
    else if (heading?.[1] !== undefined) {
      closeParagraph();
      blocks.push({ kind: "heading", text: heading[1].trim() });
    } else if (bullet?.[1] !== undefined) {
      closeParagraph();
      addItem(false, bullet[1].trim());
    } else if (numbered?.[2] !== undefined) {
      closeParagraph();
      // As in Markdown, a numbered list starts at the number of its first item
      addItem(true, numbered[2].trim(), Number(numbered[1]));
    } else paragraph.push(line.trim());
  }
  closeParagraph();
  if (code !== null) blocks.push({ kind: "code", text: code.join("\n") });
  return blocks;
}

/** The pieces of one line: `**bold**`, `` `code` `` and the plain text around them. */
export function inlineOf(text: string): Inline[] {
  const pieces: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(/\*\*([^*]+)\*\*|`([^`]+)`/g)) {
    if (match.index > last) pieces.push({ text: text.slice(last, match.index) });
    if (match[1] !== undefined) pieces.push({ bold: match[1] });
    else if (match[2] !== undefined) pieces.push({ code: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}
