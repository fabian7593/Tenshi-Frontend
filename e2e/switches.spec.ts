import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E } from "./env";
import { USERS, open, reload, resetMock, signIn } from "./helpers";

/**
 * Spec 130, 4.1 (d2): one test per switch. A module that the backend reports off is nowhere: not in the menu, not in
 * the search of screens (Ctrl+K), and its page answers 404. `/__modules` with `hide` turns modules off in `/me/context`.
 * The backend side (the API answers 404) is tested in the backend; the inventory is `src/features/switches.ts`.
 */

interface SwitchCase {
  module: string;
  /** Who would see the screen with the module on. */
  user: string;
  /** What the test backend needs to show it (its module is off by default in the mock). */
  setup?: { path: string; data: Record<string, unknown> }[];
  /** The page of the screen, the home of its area, and its name in the menu and in Ctrl+K. */
  href: string;
  home: string;
  label: string;
  /** A tab inside another page: it shows on that page, not in the menu. */
  tab?: boolean;
}

const SUPER_MULTI = "sue.super@example.com";
const AI_ON = { path: "/__ai", data: { on: true } };

const CASES: SwitchCase[] = [
  {
    module: "users",
    user: USERS.superAdmin,
    href: "/platform/users",
    home: "/platform",
    label: "Users",
  },
  {
    module: "roles",
    user: USERS.superAdmin,
    href: "/platform/roles",
    home: "/platform",
    label: "Roles",
  },
  {
    module: "audit",
    user: USERS.superAdmin,
    href: "/platform/audit",
    home: "/platform",
    label: "Audit log",
  },
  {
    module: "notification",
    user: USERS.superAdmin,
    href: "/platform/notification",
    home: "/platform",
    label: "Notification",
  },
  {
    module: "organizations",
    user: SUPER_MULTI,
    href: "/platform/organizations",
    home: "/platform",
    label: "Companies",
  },
  {
    module: "billing",
    user: USERS.superAdmin,
    href: "/platform/plans",
    home: "/platform",
    label: "Plans",
  },
  {
    module: "credits",
    user: USERS.superAdmin,
    href: "/platform/credit-packs",
    home: "/platform",
    label: "Credit packs",
  },
  {
    module: "ai",
    user: USERS.owner,
    setup: [AI_ON],
    href: "/ai/chat",
    home: "/app",
    label: "Chat",
  },
  {
    module: "prompts",
    user: USERS.superAdmin,
    setup: [AI_ON, { path: "/__prompts", data: { on: true } }],
    href: "/platform/ai/prompts",
    home: "/platform/ai",
    label: "AI prompts",
    tab: true,
  },
  {
    module: "reports",
    user: USERS.owner,
    setup: [{ path: "/__reports", data: { on: true } }],
    href: "/reports",
    home: "/app",
    label: "Reports",
  },
  {
    module: "schedules",
    user: USERS.owner,
    setup: [
      AI_ON,
      { path: "/__reports", data: { on: true } },
      { path: "/__schedules", data: { on: true } },
    ],
    href: "/schedules",
    home: "/app",
    label: "Scheduled",
  },
  // Phase 4: the operations of the platform
  {
    module: "uploads",
    user: USERS.superAdmin,
    setup: [{ path: "/__uploads", data: { on: true } }],
    href: "/platform/files",
    home: "/platform",
    label: "Files",
  },
  {
    module: "queue",
    user: USERS.superAdmin,
    setup: [{ path: "/__jobs", data: { on: true } }],
    href: "/platform/jobs",
    home: "/platform",
    label: "Background tasks",
  },
  {
    module: "webhooks",
    user: USERS.superAdmin,
    setup: [{ path: "/__webhooks", data: { on: true } }],
    href: "/platform/webhooks",
    home: "/platform",
    label: "Webhooks",
  },
  {
    module: "email",
    user: USERS.superAdmin,
    setup: [{ path: "/__email", data: { on: true } }],
    href: "/platform/email",
    home: "/platform",
    label: "Email",
  },
  {
    module: "logs",
    user: USERS.superAdmin,
    setup: [{ path: "/__system", data: { on: true } }],
    href: "/platform/logs",
    home: "/platform",
    label: "Logs",
  },
  {
    module: "cache",
    user: USERS.superAdmin,
    setup: [{ path: "/__system", data: { on: true } }],
    href: "/platform/cache",
    home: "/platform",
    label: "Cache",
  },
  {
    module: "udc",
    user: USERS.superAdmin,
    setup: [{ path: "/__lists", data: { on: true } }],
    href: "/platform/lists",
    home: "/platform",
    label: "Lists",
  },
  {
    module: "leads",
    user: USERS.superAdmin,
    setup: [{ path: "/__leads", data: { on: true } }],
    href: "/platform/leads",
    home: "/platform",
    label: "Contacts",
  },
  {
    module: "mcp",
    user: USERS.superAdmin,
    setup: [{ path: "/__mcp", data: { on: true } }],
    href: "/platform/ai-tools",
    home: "/platform",
    label: "AI tools",
  },
  {
    module: "customer_chat",
    user: USERS.owner,
    setup: [AI_ON, { path: "/__customer-chat", data: { on: true } }],
    href: "/org/customer-chat",
    home: "/org",
    label: "Chat for your customers",
    tab: true,
  },
];

const hide = (request: APIRequestContext, modules: string[]) =>
  request.post(`${E2E.mockUrl}/__modules`, { data: { hide: modules } });

const linkTo = (page: Page, href: string) => page.locator(`a[href="${href}"]`);

/** The screens Ctrl+K offers for a word. */
async function searchScreens(page: Page, word: string) {
  const dialog = page.getByRole("dialog", { name: "Command palette" });
  // The shell listens for Ctrl+K once it is ready: a press that came before is repeated
  await expect(async () => {
    if (!(await dialog.isVisible())) await page.keyboard.press("Control+k");
    await expect(dialog.getByRole("combobox")).toBeFocused({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  await page.keyboard.type(word);
  return dialog.getByRole("option", { name: word, exact: true });
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("every switch, off (spec 130, 4.1)", () => {
  for (const item of CASES) {
    test(`${item.module} off: not in the menu, not in Ctrl+K, the page closed`, async ({
      page,
      request,
    }) => {
      for (const step of item.setup ?? []) {
        await request.post(`${E2E.mockUrl}${step.path}`, { data: step.data });
      }
      await signIn(page, item.user);
      // On: the screen is there, so the test below proves something
      await open(page, item.home);
      await expect(linkTo(page, item.href).first()).toBeVisible();
      if (!item.tab) await expect(await searchScreens(page, item.label)).toHaveCount(1);

      await hide(request, [item.module]);
      await reload(page);
      await expect(linkTo(page, item.href)).toHaveCount(0);
      if (!item.tab) await expect(await searchScreens(page, item.label)).toHaveCount(0);
      // Off in the project means it does not exist: the page answers 404, for anybody
      expect((await page.goto(item.href))?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    });
  }
});
