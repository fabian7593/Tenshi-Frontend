import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * With a modal open (menu, sheet, palette) Radix hides the rest of the page from assistive technology on purpose, so
 * the page-level rules (a main landmark, a heading, content in landmarks, the skip link) cannot be judged there: they
 * are checked on the same pages with nothing open.
 */
const WHILE_MODAL = ["landmark-one-main", "page-has-heading-one", "region", "aria-hidden-focus"];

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
  const builder = new AxeBuilder({ page }).disableRules(modal ? WHILE_MODAL : []);
  // What a modal covers is dimmed and hidden on purpose: its colors are judged on the page with nothing open
  if (modal) builder.exclude('[aria-hidden="true"]');
  const results = await builder.analyze();
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe on ${label}`).toEqual([]);
}
