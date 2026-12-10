import { expect, type Page } from "@playwright/test";

/**
 * The color of a company while the person goes from page to page without loading the document again. The color travels in a
 * `<style>` with the nonce of the Content-Security-Policy, and the document keeps the policy it was loaded with: a style
 * that brings the nonce of a later request is refused, in silence, and the page stays in the color of the app.
 */

/** A color as the browser writes it (`#0f766e` is `rgb(15, 118, 110)`). */
export const rgb = (hex: string): string =>
  `rgb(${[1, 3, 5].map((start) => String(parseInt(hex.slice(start, start + 2), 16))).join(", ")})`;

/** The accent the page wears now, worked out by the browser on an element of its own. */
export const accentOf = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const probe = document.createElement("i");
    document.body.append(probe);
    probe.style.color = "var(--accent)";
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  });

export const expectAccent = (page: Page, color: string): Promise<void> =>
  expect.poll(() => accentOf(page)).toBe(color);

/**
 * Every complaint of the policy in the console about something of this web, from now on and through every page. Some
 * antivirus programs write their own script and styles in the pages that are plain http: the policy refuses those too, and
 * they are not ours (the message says which file asked for it).
 */
export function refusals(page: Page): string[] {
  const found: string[] = [];
  page.on("console", (message) => {
    if (!/Content.Security.Policy/i.test(message.text())) return;
    const from = message.location().url;
    if (from === "" || new URL(from).host === new URL(page.url()).host) found.push(message.text());
  });
  return found;
}

/** Marks this document: a page loaded again loses the mark. */
export const markDocument = (page: Page): Promise<void> =>
  page.evaluate(() => {
    document.documentElement.dataset.sameDocument = "yes";
  });

/** The document is still the one that was marked: nothing was loaded again on the way. */
export const expectSameDocument = (page: Page): Promise<void> =>
  expect(page.locator("html")).toHaveAttribute("data-same-document", "yes");
