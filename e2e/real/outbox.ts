import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * The emails of the backend in test: with `EMAIL.PROVIDER = "outbox"` it writes each one as `<date>_<recipient>_<subject>.html`
 * and `.eml` in a folder instead of sending it. These helpers read that folder to find the link a person would click.
 */

/** The same cleaning the backend does to put an address or a subject in a file name. */
export function fileNamePart(text: string, maxLength: number): string {
  const clean = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, maxLength)
    .replace(/[-.]+$/g, "");
  return clean === "" ? "x" : clean;
}

const decodeEntities = (text: string): string =>
  text
    .replace(/&amp;/g, "&")
    .replace(/&#x2F;/gi, "/")
    .replace(/&#38;/g, "&")
    .replace(/&quot;/g, '"');

/** The files of the emails sent to `address`, the newest first. */
export function emailsTo(outboxDir: string, address: string): string[] {
  const marker = `_${fileNamePart(address, 40)}_`;
  let names: string[];
  try {
    names = readdirSync(outboxDir);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith(".html") && name.includes(marker))
    .sort()
    .reverse()
    .map((name) => path.join(outboxDir, name));
}

/** Every link of an email (the `href` of its anchors), in order. */
export function linksOf(html: string): string[] {
  return [...html.matchAll(/href=["']([^"']+)["']/gi)].map((match) =>
    decodeEntities(match[1] ?? ""),
  );
}

/**
 * Waits for an email to `address` with a link whose address matches `shape` (for example `/confirm/`) and returns the
 * path of that link, which the web serves. `after` ignores the emails that were there before (the files are named by date).
 */
export async function waitForLink(
  outboxDir: string,
  address: string,
  shape: RegExp,
  options: { ignore?: ReadonlySet<string>; timeoutMs?: number } = {},
): Promise<string> {
  const deadline = Date.now() + (options.timeoutMs ?? 30_000);
  for (;;) {
    for (const file of emailsTo(outboxDir, address)) {
      if (options.ignore?.has(file) === true) continue;
      const link = linksOf(readFileSync(file, "utf8")).find((item) => shape.test(item));
      if (link !== undefined) {
        const url = new URL(link);
        return `${url.pathname}${url.search}`;
      }
    }
    if (Date.now() > deadline)
      throw new Error(
        `No email to ${address} with a link like ${String(shape)} reached the outbox`,
      );
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
}

/** The emails to an address that exist now: to tell the next one from them. */
export function snapshotOf(outboxDir: string, address: string): ReadonlySet<string> {
  return new Set(emailsTo(outboxDir, address));
}
