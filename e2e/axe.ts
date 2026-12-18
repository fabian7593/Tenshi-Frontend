import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * With a modal open (menu, sheet, palette) Radix hides the rest of the page from assistive technology on purpose, so
 * the page-level rules (a main landmark, a heading, content in landmarks, the skip link) cannot be judged there: they
 * are checked on the same pages with nothing open.
 */
const WHILE_MODAL = ["landmark-one-main", "page-has-heading-one", "region", "aria-hidden-focus"];

/**
 * Firefox (as of the version of Playwright pinned here) crashes the page while axe evaluates `aria-dialog-name` on an
 * open Radix dialog. The rule runs on Chromium and WebKit, and the component tests check that every dialog has a name.
 */
const FIREFOX_DIALOG_CRASH = ["aria-dialog-name"];

/** Waits until what is opening or fading in stops moving (2 s at most: some animations never end). */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
      ),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]),
  );
}

export async function expectNoViolations(page: Page, label: string, modal = false): Promise<void> {
  // The title of a page that comes in parts arrives after its first content
  await expect(page, `title of ${label}`).toHaveTitle(/\S/);
  // Colors are judged on the final frame, not in the middle of a fade-in
  await settled(page);
  const skipped = [
    ...(modal ? WHILE_MODAL : []),
    ...(modal && test.info().project.name === "firefox" ? FIREFOX_DIALOG_CRASH : []),
  ];
  const results = await new AxeBuilder({ page }).disableRules(skipped).analyze();
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe on ${label}`).toEqual([]);
}
