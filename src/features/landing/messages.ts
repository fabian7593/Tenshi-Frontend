import "server-only";
import { getMessages } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import { isLandingDocument } from "./request";

/** What the parts of the landing that run in the browser say: the menus of language and theme, the form, the prices. */
const IN_THE_BROWSER = [
  "ui",
  "shell",
  "errors",
  "leads.form",
  "billing.pricing",
  "billing.card",
  "billing.seats",
] as const;

/** Only the branches at these paths. Pure. */
export function pickMessages(
  messages: AbstractIntlMessages,
  paths: readonly string[],
): AbstractIntlMessages {
  const picked: AbstractIntlMessages = {};
  for (const path of paths) {
    const keys = path.split(".");
    let from: AbstractIntlMessages[string] | undefined = messages;
    for (const key of keys) from = typeof from === "object" ? from[key] : undefined;
    if (from === undefined) continue;
    let to = picked;
    for (const key of keys.slice(0, -1)) {
      to[key] ??= {};
      to = to[key] as AbstractIntlMessages;
    }
    to[keys.at(-1) ?? ""] = from;
  }
  return picked;
}

/**
 * The texts the landing sends to the browser, or `null` when this document is not the landing (the usual: all of them).
 * The whole app is 420 KB of texts, and a visitor reads one page (specs/150-landing.md, section 4.2). Who leaves the
 * landing loads the next page whole, so nothing is ever missing there.
 */
export async function landingMessages(): Promise<AbstractIntlMessages | null> {
  if (!(await isLandingDocument())) return null;
  return pickMessages(await getMessages(), IN_THE_BROWSER);
}
